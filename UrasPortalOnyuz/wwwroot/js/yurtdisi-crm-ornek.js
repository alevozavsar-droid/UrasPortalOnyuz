// ============================================================
// YURT DIŞI SATIŞ CRM — TEMSİLİ VERİ (4 Ara 2026)
// Canlı SAP B1 / üretim / depo / sevkiyat bağlantısı henüz yok. Bu dosyadaki sipariş, teklif, numune, fırsat, ziyaret, görev … kayıtları
// "Yurt Dışı Satış CRM Yönetim Merkezi · IT Geliştirme Talebi Rev. 2.0 (04.12.2026)" belgesindeki örnekleri ve kabul testlerini taşıyan
// TEMSİLİ kayıtlardır; ekranda "Temsili" diye işaretlenir. Canlı bağlantı kurulduğunda yalnız bu dosyanın yerini sunucu verisi alır:
// ekran (yurtdisi-crm.js) kayıtların biçimine bağlıdır, kaynağına değil.
//   Müşteriler: cari kodu Cari Master'da (Cari Kart v13) varsa kart oradan bağlanır (ad, ülke, faaliyet eşleştirme, tahsilat özeti);
//   Cari Master'da olmayan müşteri / aday "Temsili Cari" olarak işaretlenir.
// Kabul örnekleri (belge s. 5–9, 14):
//   N-018 (12 Kas) → T-086 (20 Kas, 1.200 kg × 8 €) → S-1042 (24 Kas, 1.000 kg): 2 Ara 600 kg sevk, 3 Ara 400 kg kalite kontrolde · 1 gün gecikti · açık 3.200 €
//   Aralık özeti: net satış 72.000 € / hedef 240.000 € (%30) · 12 açık sipariş 48.200 € · 3 geciken sipariş · 8 sonuç bekleyen numune · 5 geciken aksiyon
//   Kasım 2026 · Sevgi Kaya: 12 teklif, 5'i siparişe döndü (%41,7), 4 açık, 3 ret; Ekim tekliflerinden 2 dönüşle Kasım dönüşü 7; 3 yeni cari; 6 saha ziyareti; 8 yeni aday
// Satış temsilcileri gerçek listedir (Cari Master › SatisTemsilciUnvan); müşteri / ürün adları temsilidir.
// ============================================================
(() => {
  'use strict';
  const KESIM = '2026-12-04';
  const SK = 'Sevgi Kaya', AG = 'Aksel Güler', BO = 'Berkan Özkan', VM = 'Vusal Musayev', EK = 'Erman Kaval', AK = 'Ali Kemal Gündoğan';
  const UNVAN = { [SK]: 'Uras Kimya Yurt Dışı Satış Temsilcisi', [AG]: 'ALV Kimya Yurt Dışı Satış Temsilcisi', [BO]: 'Inknovators Yurt Dışı Satış Temsilcisi', [VM]: 'Özbekistan Şube Satış Temsilcisi', [EK]: 'Amerika-Meksika-Mısır Şube Satış Temsilcisi', [AK]: 'Fas-Tunus-Cezayir Şube Satış Temsilcisi' };
  const g = (ay, gun, yil) => `${yil || 2026}-${String(ay).padStart(2, '0')}-${String(gun).padStart(2, '0')}`;
  // ürünler: kod → [ad, faaliyet ana grubu, faaliyet grubu, birim, ürün sınıfı, ürün grubu, ürün serisi] — Cari Kart v13 ürün hiyerarşisi (temsili adlar)
  const URUN = { PB: ['Plastisol Beyaz PB-100', 'Boya Grubu', 'Emprime', 'kg', 'Plastisol Boyalar', 'Beyaz Plastisol', 'PB Serisi'], SB: ['Su Bazlı Emprime Boyası SB-240', 'Boya Grubu', 'Emprime', 'kg', 'Su Bazlı Boyalar', 'Su Bazlı Emprime', 'SB Serisi'],
    PP: ['Pigment Baskı Patı PP-55', 'Boya Grubu', 'Emprime', 'kg', 'Baskı Patları', 'Pigment Baskı Patı', 'PP Serisi'], EF: ['Özel Efekt Patı EF-30', 'Boya Grubu', 'Emprime', 'kg', 'Baskı Patları', 'Özel Efekt Patı', 'EF Serisi'],
    DF: ['DTF Mürekkebi DF-W', 'Boya Grubu', 'Dijital', 'L', 'Dijital Mürekkepler', 'DTF Mürekkebi', 'DF Serisi'], SM: ['Sublimasyon Mürekkebi SM-CMYK', 'Boya Grubu', 'Dijital', 'L', 'Dijital Mürekkepler', 'Sublimasyon Mürekkebi', 'SM Serisi'],
    KG: ['Süblime Transfer Kâğıdı 100 g', 'Kağıt Grubu', 'Süblime Kağıt', 'palet', 'Transfer Kâğıtları', 'Süblime Transfer Kâğıdı', '100 g Serisi'] };

  // ---------- müşteriler ve adaylar: anahtar → [cari kodu, kısa ad, unvan, ülke, şehir, şirket, temsilci, faaliyet grubu, durum, kaynak, aday tarihi, cari açılış, ek] ----------
  const MUSTERI = {
    PT: ['120.901', 'Estamparia Lusitana', 'Estamparia Lusitana, Lda.', 'Portekiz', 'Porto', 'Uras Kimya', SK, 'Emprime', 'Mevcut', 'Fuar', g(5, 21), g(6, 15), { fuar: 'FU-01', potansiyel: 140000, ihtiyac: 'Plastisol ve su bazlı emprime boyası', yetkili: 'Rui Almeida' }],
    DE: ['120.008', 'TextilDruck GmbH', 'TextilDruck GmbH', 'Almanya', 'Münih', 'Uras Kimya', SK, 'Emprime', 'Mevcut', 'Referans', g(2, 10, 2024), g(3, 1, 2024), { potansiyel: 260000, ihtiyac: 'Su bazlı emprime boyası; dijital mürekkep denemesi', ekFaaliyet: [['Boya Grubu', 'Dijital', BO]] }],
    IT: ['120.010', 'Sublitex S.p.A.', 'Sublitex S.p.A.', 'İtalya', 'Como', 'Avrupa Paper', BO, 'Süblime Kağıt', 'Mevcut', 'Fuar', g(6, 11, 2025), g(7, 4, 2025), { fuar: 'FU-02', potansiyel: 310000, ihtiyac: 'Süblime transfer kâğıdı' }],
    EG: ['120.012', 'Nile Textile', 'Nile Textile Co.', 'Mısır', 'Kahire', 'Uras Kimya', EK, 'Dijital', 'Mevcut', 'Şube Ziyareti', g(9, 3, 2025), g(10, 1, 2025), { potansiyel: 90000, ihtiyac: 'DTF mürekkebi' }],
    PK: ['120.013', 'Lahore Prints', 'Lahore Prints (Pvt.) Ltd.', 'Pakistan', 'Lahor', 'Uras Kimya', SK, 'Emprime', 'Pasif', 'Referans', g(1, 20, 2025), g(2, 12, 2025), { potansiyel: 60000, sonAlim: g(7, 18), kayipNeden: 'Alım Periyodu Aşıldı (120 Gün)', aksiyon: 'Yeni fiyat listesi ve numuneyle ziyaret planı' }],
    US: ['120.014', 'Sublimation Supply', 'Sublimation Supply Inc.', 'ABD', 'Atlanta', 'Avrupa Paper', EK, 'Süblime Kağıt', 'Mevcut', 'Web Formu', g(4, 2, 2025), g(5, 8, 2025), { potansiyel: 280000, ihtiyac: 'Süblime transfer kâğıdı' }],
    PL: ['120.015', 'Warszawa Papier', 'Warszawa Papier Sp. z o.o.', 'Polonya', 'Varşova', 'Avrupa Paper', BO, 'Süblime Kağıt', 'Mevcut', 'Referans', g(8, 14, 2025), g(9, 9, 2025), { potansiyel: 120000, ihtiyac: 'Süblime transfer kâğıdı' }],
    BD: ['120.016', 'Dhaka Dyeing', 'Dhaka Dyeing Ltd.', 'Bangladeş', 'Dakka', 'Alv Kimya', AG, 'Emprime', 'Mevcut', 'Ziyaret', g(11, 5, 2024), g(12, 2, 2024), { potansiyel: 330000, ihtiyac: 'Su bazlı emprime ve sublimasyon mürekkebi' }],
    MA: ['120.017', 'Casablanca Textile', 'Casablanca Textile SARL', 'Fas', 'Kazablanka', 'Daf Kimya', AK, 'Emprime', 'Mevcut', 'Şube Ziyareti', g(3, 17, 2025), g(4, 22, 2025), { potansiyel: 110000, ihtiyac: 'Pigment baskı patı' }],
    UZ: ['120.019', 'Tashkent Print', 'Tashkent Print MChJ', 'Özbekistan', 'Taşkent', 'Uras Kimya', VM, 'Emprime', 'Mevcut', 'Şube Ziyareti', g(2, 6), g(3, 12), { potansiyel: 95000, ihtiyac: 'Plastisol boya' }],
    ES: ['120.902', 'Tintas Ibérica', 'Tintas Ibérica S.L.', 'İspanya', 'Barselona', 'Uras Kimya', SK, 'Emprime', 'Mevcut', 'Fuar', g(11, 2), g(11, 12), { fuar: 'FU-01', potansiyel: 85000, ihtiyac: 'Plastisol beyaz', cariAcan: 'Nazlı Erdem' }],
    GR: ['120.903', 'Hellas Print', 'Hellas Print A.E.', 'Yunanistan', 'Selanik', 'Uras Kimya', SK, 'Emprime', 'Mevcut', 'Ziyaret', g(11, 3), g(11, 18), { potansiyel: 70000, ihtiyac: 'Pigment baskı patı ve efekt patı', cariAcan: 'Nazlı Erdem' }],
    RO: ['120.904', 'Carpat Textil', 'Carpat Textil S.R.L.', 'Romanya', 'Kaloşvar', 'Uras Kimya', SK, 'Emprime', 'Mevcut', 'Referans', g(11, 10), g(11, 26), { potansiyel: 100000, ihtiyac: 'Özel efekt patı', cariAcan: 'Nazlı Erdem' }],
    UK: ['120.905', 'Pennine Textiles', 'Pennine Textiles Ltd.', 'İngiltere', 'Manchester', 'Uras Kimya', SK, 'Emprime', 'Kaybedilen', 'Referans', g(1, 15, 2025), g(2, 10, 2025), { potansiyel: 75000, sonAlim: g(5, 30), kayipTarih: g(9, 15), kayipNeden: 'Rakip Fiyatı (Yerel Üretici)', aksiyon: 'Yeni seriyle fiyat revizyonu teklifi' }],
    NL: [null, 'Lowland Inks', 'Lowland Inks B.V.', 'Hollanda', 'Tilburg', 'Uras Kimya', SK, 'Dijital', 'Aday', 'Web Formu', g(11, 4), null, { potansiyel: 40000, ihtiyac: 'DTF mürekkebi', asama: 'Teklif Reddedildi' }],
    BG: [null, 'Balkan Print', 'Balkan Print OOD', 'Bulgaristan', 'Filibe', 'Uras Kimya', SK, 'Emprime', 'Aday', 'Ziyaret', g(11, 6), null, { potansiyel: 45000, ihtiyac: 'Plastisol beyaz', asama: 'Teklif Verildi' }],
    RS: [null, 'Sava Tekstil', 'Sava Tekstil d.o.o.', 'Sırbistan', 'Novi Sad', 'Uras Kimya', SK, 'Emprime', 'Aday', 'Referans', g(11, 11), null, { potansiyel: 30000, ihtiyac: 'Pigment baskı patı', asama: 'Teklif Reddedildi' }],
    HU: [null, 'Pannon Color', 'Pannon Color Kft.', 'Macaristan', 'Debrecen', 'Uras Kimya', SK, 'Emprime', 'Aday', 'E-posta', g(11, 17), null, { potansiyel: 50000, ihtiyac: 'Su bazlı emprime boyası', asama: 'Müzakere' }],
    CZ: [null, 'Bohemia Print', 'Bohemia Print s.r.o.', 'Çekya', 'Brno', 'Uras Kimya', SK, 'Dijital', 'Aday', 'Fuar', g(11, 20), null, { fuar: 'FU-03', potansiyel: 35000, ihtiyac: 'DTF mürekkebi', asama: 'Numune' }],
    MX: [null, 'Estampados del Norte', 'Estampados del Norte S.A. de C.V.', 'Meksika', 'Monterrey', 'Uras Kimya', EK, 'Emprime', 'Aday', 'Şube Ziyareti', g(10, 8), null, { potansiyel: 120000, ihtiyac: 'Plastisol boya', asama: 'Teklif Verildi' }],
    TN: [null, 'Tunis Textile', 'Tunis Textile SARL', 'Tunus', 'Tunus', 'Daf Kimya', AK, 'Emprime', 'Aday', 'Şube Ziyareti', g(10, 21), null, { potansiyel: 65000, ihtiyac: 'Pigment baskı patı', asama: 'Müzakere' }],
    UZ2: [null, 'Samarkand Tekstil', 'Samarkand Tekstil MChJ', 'Özbekistan', 'Semerkant', 'Uras Kimya', VM, 'Emprime', 'Aday', 'Şube Ziyareti', g(11, 13), null, { potansiyel: 55000, ihtiyac: 'Plastisol boya', asama: 'Teklif Verildi' }],
    BD2: [null, 'Chittagong Knit', 'Chittagong Knit Ltd.', 'Bangladeş', 'Chittagong', 'Alv Kimya', AG, 'Emprime', 'Aday', 'Referans', g(11, 24), null, { potansiyel: 150000, ihtiyac: 'Su bazlı emprime boyası', asama: 'Numune' }]
  };

  // ---------- siparişler: [no, tarih, müşteri, ürün, miktar, birim fiyat, partiler [[miktar, plan çıkış, fiilî çıkış, aşama, ek]], ek] ----------
  const B = (birim, neden, tarih, sorumlu, sonraki) => ({ birim, neden, tarih, sorumlu, sonraki });
  const SIPARIS = [
    ['S-1029', g(10, 20), 'DE', 'SB', 800, 6.3, [[800, g(10, 30), g(10, 30)]], { teklif: 'T-070', numune: 'N-010' }],
    ['S-1034', g(11, 5), 'DE', 'SB', 1000, 6.5, [[1000, g(11, 14), g(11, 14)]], { teklif: 'T-071' }],
    ['S-1035', g(11, 8), 'PL', 'KG', 10, 450, [[10, g(11, 20), null]], { iptal: 10, iptalNeden: 'Müşteri siparişi iptal etti (stok fazlası)', iptalTarih: g(11, 12) }],
    ['S-1036', g(11, 10), 'ES', 'PB', 600, 7, [[600, g(11, 20), g(11, 20)]], { teklif: 'T-080' }],
    ['S-1037', g(11, 12), 'BD', 'SB', 2500, 6.2, [[2500, g(12, 2), g(12, 2)]], { teklif: 'T-075', numune: 'N-013' }],
    ['S-1038', g(11, 16), 'GR', 'PP', 750, 6, [[750, g(11, 27), g(11, 27)]], { teklif: 'T-082', numune: 'N-015' }],
    ['S-1039', g(11, 17), 'PT', 'PB', 500, 7, [[500, g(11, 26), g(11, 26)]], { teklif: 'T-074' }],
    ['S-1040', g(11, 19), 'DE', 'SB', 1500, 6.2, [[1500, g(11, 30), g(11, 30)]], { teklif: 'T-084' }],
    ['S-1041', g(11, 21), 'IT', 'KG', 40, 455, [[40, g(12, 1), g(12, 1)]], { teklif: 'T-076', numune: 'N-014' }],
    ['S-1042', g(11, 24), 'PT', 'PB', 1000, 8, [[600, g(12, 2), g(12, 2)], [400, g(12, 3), null, 'Kalite Kontrolde', B('Kalite', 'Viskozite ölçümü tekrarlanıyor; parti onayı bekleniyor', g(12, 2), 'Kalite Güvence', 'Onay sonrası aynı gün sevk')]], { teklif: 'T-086', numune: 'N-018', ilkTermin: g(12, 3) }],
    ['S-1043', g(11, 24), 'US', 'KG', 35, 600, [[35, g(12, 3), g(12, 3)]], { teklif: 'T-077' }],
    ['S-1044', g(11, 25), 'MA', 'PP', 500, 9, [[500, g(11, 30), null, 'Üretimde', B('Üretim', 'Karıştırma hattı arızası; üretim 2 gün durdu', g(11, 28), 'Üretim Planlama', 'Hat devreye alınınca öncelikli üretim')]], { teklif: 'T-078', ilkTermin: g(11, 28), terminGecmisi: [[g(11, 28), g(11, 30), 'Hat arızası nedeniyle ertelendi', 'Üretim Planlama', '2026-11-27 16:10']] }],
    ['S-1045', g(11, 25), 'EG', 'DF', 300, 12, [[300, g(12, 1), null, 'Hammadde Bekleniyor', B('Satınalma', 'Pigment sevkiyatı gümrükte bekliyor', g(11, 27), 'Satınalma', 'Gümrük çıkışı sonrası üretime alınacak')]], { teklif: 'T-091' }],
    ['S-1046', g(11, 27), 'RO', 'EF', 1250, 10, [[1250, g(12, 4), g(12, 4)]], { teklif: 'T-088' }],
    ['S-1047', g(11, 27), 'UZ', 'PB', 650, 6, [[650, g(12, 5), null, 'Sevkiyata Hazır', B('Lojistik', 'Araç planlandı; yükleme 5 Aralık', g(12, 3), 'Lojistik', 'Yükleme ve çıkış belgesi')]], { teklif: 'T-092' }],
    ['S-1048', g(11, 26), 'BD', 'SB', 800, 7.5, [[800, g(12, 7), null, 'Üretimde', B('Üretim', 'Üretim planına göre ilerliyor', g(12, 1), 'Üretim Planlama', 'Üretim bitişi 6 Aralık')]], { teklif: 'T-093' }],
    ['S-1049', g(11, 28), 'PL', 'KG', 12, 400, [[12, g(12, 14), null, 'Planlamada', B('Planlama', 'Üretim emri açılacak', g(11, 30), 'Üretim Planlama', 'Emir açılışı 8 Aralık')]], { teklif: 'T-094' }],
    ['S-1050', g(11, 30), 'GR', 'PP', 400, 10, [[400, null, null, 'Sipariş Onayı Bekleniyor', B('Satış', 'Müşterinin imzalı sipariş onayı bekleniyor', g(11, 30), 'Satış', 'Onay gelince termin verilecek')]], {}],
    ['S-1051', g(11, 30), 'IT', 'KG', 12, 450, [[12, g(12, 10), null, 'Hazırlanıyor', B('Depo', 'Paletleme ve etiketleme sürüyor', g(12, 3), 'Depo', 'Paketleme bitişi 9 Aralık')]], { teklif: 'T-095' }],
    ['S-1052', g(12, 1), 'BD', 'SM', 250, 14, [[250, null, null, 'Ödeme Bekleniyor', B('Finans', 'Peşin ödeme bekleniyor', g(12, 1), 'Finans', 'Ödeme teyidinden sonra üretime alınacak')]], { teklif: 'T-096' }],
    ['S-1053', g(12, 2), 'DE', 'SB', 700, 5, [[700, g(12, 21), null, 'Üretimde', B('Üretim', 'Üretim planına göre ilerliyor', g(12, 3), 'Üretim Planlama', 'Üretim bitişi 18 Aralık')]], { teklif: 'T-101' }],
    ['S-1054', g(12, 2), 'ES', 'PB', 425, 8, [[425, g(12, 9), null, 'Kalite Kontrolde', B('Kalite', 'Parti testi sürüyor', g(12, 4), 'Kalite Güvence', 'Onay 8 Aralık')]], { teklif: 'T-102' }],
    ['S-1055', g(12, 3), 'US', 'KG', 4, 600, [[4, g(12, 16), null, 'Çıkış Planlandı', B('Lojistik', 'Konteyner rezervasyonu yapıldı', g(12, 3), 'Lojistik', 'Yükleme 15 Aralık')]], { teklif: 'T-100' }]
  ];
  // geçmiş aylar (Eylül – Kasım): tamamı sevk edilmiş ve faturalanmış doğrudan siparişler (teklif bağlantısı yok → dönüşüm sayılarını etkilemez)
  const GECMIS = [['DE', 'SB', 6.4, 1100], ['IT', 'KG', 455, 30], ['EG', 'DF', 12, 420], ['US', 'KG', 600, 28], ['PL', 'KG', 400, 22], ['BD', 'SB', 6.2, 2600], ['MA', 'PP', 9, 700], ['UZ', 'PB', 6, 900], ['PT', 'PB', 7.5, 650], ['PK', 'PB', 6.8, 0]];
  let sira = 900;
  [9, 10, 11].forEach((ay, ai) => GECMIS.forEach(([m, u, fiyat, miktar], mi) => {
    if (!miktar) return; const q = Math.round(miktar * (0.82 + ((ai * 3 + mi * 5) % 7) * 0.06)), gun = 3 + ((mi * 4 + ai * 5) % 17);
    SIPARIS.push([`S-${String(++sira).padStart(4, '0')}`, g(ay, gun), m, u, q, fiyat, [[q, g(ay, Math.min(28, gun + 9)), g(ay, Math.min(28, gun + 9))]], {}]);
  }));

  // ---------- teklifler: [no, ilk gönderim, müşteri, ürün, miktar, birim fiyat, durum, ek] ----------
  const TEKLIF = [
    ['T-070', g(10, 12), 'DE', 'SB', 800, 6.3, 'Kazanıldı', { numune: 'N-010' }], ['T-071', g(10, 14), 'DE', 'SB', 1000, 6.5, 'Kazanıldı', {}],
    ['T-072', g(10, 16), 'PK', 'PB', 900, 6.8, 'Reddedildi', { kayipNeden: 'Fiyat', numune: 'N-012' }], ['T-073', g(10, 19), 'UK', 'PP', 600, 6.1, 'Süresi Doldu', { kayipNeden: 'Yanıt Alınamadı' }],
    ['T-074', g(10, 22), 'PT', 'PB', 500, 7, 'Kazanıldı', {}],
    ['T-075', g(11, 2), 'BD', 'SB', 2500, 6.2, 'Kazanıldı', { numune: 'N-013' }], ['T-076', g(11, 6), 'IT', 'KG', 40, 455, 'Kazanıldı', { numune: 'N-014' }], ['T-077', g(11, 9), 'US', 'KG', 35, 600, 'Kazanıldı', {}], ['T-078', g(11, 10), 'MA', 'PP', 500, 9, 'Kazanıldı', {}],
    // Kasım 2026 · Sevgi Kaya: 12 teklif (T-079 … T-090)
    ['T-079', g(11, 3), 'DE', 'SB', 900, 6.5, 'Açık', { takip: g(11, 28) }],
    ['T-080', g(11, 4), 'ES', 'PB', 600, 7, 'Kazanıldı', {}],
    ['T-081', g(11, 5), 'NL', 'DF', 200, 22, 'Reddedildi', { kayipNeden: 'Fiyat', numune: 'N-016' }],
    ['T-082', g(11, 9), 'GR', 'PP', 750, 6, 'Kazanıldı', { numune: 'N-015' }],
    ['T-083', g(11, 10), 'BG', 'PB', 400, 7.2, 'Açık', { numune: 'N-017', takip: g(12, 8) }],
    ['T-084', g(11, 12), 'DE', 'SB', 1500, 6.2, 'Kazanıldı', { revizyon: [[2, g(11, 16), 'Miktar 1.200 kg → 1.500 kg; birim fiyat 6,40 € → 6,20 €']] }],
    ['T-085', g(11, 13), 'RS', 'PP', 300, 6.4, 'Reddedildi', { kayipNeden: 'Rakip Fiyatı' }],
    ['T-086', g(11, 20), 'PT', 'PB', 1200, 8, 'Kısmen Siparişe Dönüştü', { numune: 'N-018', takip: g(12, 10), revizyon: [[2, g(11, 22), 'Teslim şekli FCA → CIP Leixões; fiyat değişmedi']] }],
    ['T-087', g(11, 23), 'HU', 'SB', 500, 6.6, 'Müzakerede', { takip: g(12, 7) }],
    ['T-088', g(11, 24), 'RO', 'EF', 1250, 10, 'Kazanıldı', {}],
    ['T-089', g(11, 26), 'CZ', 'DF', 150, 21, 'Reddedildi', { kayipNeden: 'Vade Koşulu' }],
    ['T-090', g(11, 30), 'ES', 'SB', 700, 6.5, 'Açık', { takip: g(12, 9) }],
    ['T-091', g(11, 12), 'EG', 'DF', 300, 12, 'Kazanıldı', {}], ['T-092', g(11, 15), 'UZ', 'PB', 650, 6, 'Kazanıldı', {}], ['T-093', g(11, 18), 'BD', 'SB', 800, 7.5, 'Kazanıldı', {}], ['T-094', g(11, 20), 'PL', 'KG', 12, 400, 'Kazanıldı', {}],
    ['T-095', g(11, 22), 'IT', 'KG', 12, 450, 'Kazanıldı', {}], ['T-096', g(11, 25), 'BD', 'SM', 250, 14, 'Kazanıldı', {}],
    ['T-097', g(11, 26), 'MX', 'PB', 1200, 6, 'Açık', { numune: 'N-025', takip: g(12, 12) }], ['T-098', g(11, 27), 'TN', 'PP', 800, 8, 'Müzakerede', { numune: 'N-020', takip: g(12, 6) }], ['T-099', g(11, 28), 'UZ2', 'PB', 650, 6, 'Açık', { takip: g(12, 11) }],
    ['T-100', g(12, 1), 'US', 'KG', 4, 600, 'Kazanıldı', {}], ['T-101', g(12, 1), 'DE', 'SB', 700, 5, 'Kazanıldı', {}], ['T-102', g(12, 1), 'ES', 'PB', 425, 8, 'Kazanıldı', {}],
    ['T-103', g(12, 2), 'RO', 'EF', 490, 10, 'Açık', { takip: g(12, 12) }], ['T-104', g(12, 3), 'BG', 'SB', 400, 6, 'Açık', { takip: g(12, 15) }]
  ];

  // ---------- numuneler: [no, müşteri, ürün, miktar, talep, gönderim, teslim, durum, sonuç tarihi, geri bildirim, sonraki takip, ek] ----------
  const NUMUNE = [
    ['N-010', 'DE', 'SB', 5, g(9, 4), g(9, 10), g(9, 14), 'Onaylandı', g(9, 24), 'Renk haslığı ve el tuşesi uygun bulundu', null, { teklif: 'T-070' }],
    ['N-012', 'PK', 'PB', 5, g(9, 28), g(10, 5), g(10, 12), 'Reddedildi', g(10, 20), 'Viskozite makine ayarına uymadı', null, { teklif: 'T-072', neden: 'Viskozite' }],
    ['N-013', 'BD', 'SB', 10, g(10, 6), g(10, 12), g(10, 19), 'Onaylandı', g(10, 28), 'Yıkama haslığı testi geçti', null, { teklif: 'T-075' }],
    ['N-014', 'IT', 'KG', 2, g(10, 14), g(10, 20), g(10, 24), 'Onaylandı', g(11, 2), 'Transfer verimi %96; onaylandı', null, { teklif: 'T-076' }],
    ['N-015', 'GR', 'PP', 5, g(10, 29), g(11, 2), g(11, 5), 'Onaylandı', g(11, 7), 'Baskı keskinliği uygun', null, { teklif: 'T-082' }],
    ['N-016', 'NL', 'DF', 2, g(10, 30), g(11, 3), g(11, 8), 'Reddedildi', g(11, 14), 'Kuruma süresi beklentinin üzerinde', null, { teklif: 'T-081', neden: 'Kuruma Süresi' }],
    ['N-017', 'BG', 'PB', 5, g(11, 1), g(11, 5), g(11, 10), 'Onaylandı', g(11, 17), 'Örtücülük uygun; fiyat görüşülüyor', g(12, 1), { teklif: 'T-083' }],
    ['N-018', 'PT', 'PB', 5, g(11, 9), g(11, 12), g(11, 16), 'Onaylandı', g(11, 19), 'Test baskısı onaylandı; 1.200 kg için teklif istendi', null, { teklif: 'T-086' }],
    ['N-019', 'DE', 'SM', 2, g(11, 10), g(11, 14), g(11, 18), 'Revizyon İstendi', g(11, 25), 'Macenta tonu açık bulundu', g(12, 5), { neden: 'Renk Tonu', surum: 2, surumNot: 'Sürüm 2 AR-GE tarafından hazırlanıyor (hedef 8 Aralık)' }],
    ['N-020', 'TN', 'PP', 5, g(11, 11), g(11, 16), g(11, 21), 'Onaylandı', g(11, 26), 'Onaylandı; fiyat müzakeresi sürüyor', g(12, 6), { teklif: 'T-098' }],
    ['N-021', 'GR', 'EF', 3, g(11, 16), g(11, 20), g(11, 25), 'Sonuç Bekleniyor', null, '', g(12, 5), {}],
    ['N-022', 'HU', 'SB', 5, g(11, 20), g(11, 24), g(11, 28), 'Test Başladı', null, 'Müşteri test baskısına başladı', g(12, 8), {}],
    ['N-023', 'BD2', 'SB', 10, g(11, 13), g(11, 18), g(11, 24), 'Sonuç Bekleniyor', null, '', g(12, 4), {}],
    ['N-024', 'PL', 'KG', 1, g(11, 15), g(11, 19), g(11, 23), 'Sonuç Bekleniyor', null, '', g(12, 7), {}],
    ['N-025', 'MX', 'PB', 5, g(11, 16), g(11, 21), g(11, 30), 'Test Başladı', null, 'Üretim hattında deneme baskısı yapılıyor', g(12, 9), { teklif: 'T-097' }],
    ['N-026', 'MA', 'EF', 3, g(11, 18), g(11, 22), g(11, 27), 'Sonuç Bekleniyor', null, '', g(12, 6), {}],
    ['N-027', 'UZ2', 'PB', 5, g(11, 21), g(11, 25), g(12, 1), 'Sonuç Bekleniyor', null, '', g(12, 10), {}],
    ['N-028', 'EG', 'DF', 2, g(11, 22), g(11, 26), g(12, 2), 'Sonuç Bekleniyor', null, '', g(12, 11), {}],
    ['N-029', 'RO', 'SB', 5, g(11, 27), g(12, 1), null, 'Sevkte', null, '', g(12, 8), { tasiyici: 'DHL Express', takipNo: 'DHL 4471 2290 36' }],
    ['N-030', 'US', 'KG', 1, g(11, 28), g(12, 2), null, 'Sevkte', null, '', g(12, 10), { tasiyici: 'UPS', takipNo: '1Z 84X 21 04 5521' }],
    ['N-031', 'CZ', 'DF', 2, g(11, 30), null, null, 'AR-GE\'de Hazırlanıyor', null, '', g(12, 8), { hedef: g(12, 8) }],
    ['N-032', 'IT', 'KG', 1, g(12, 2), null, null, 'AR-GE\'de Hazırlanıyor', null, '', g(12, 9), { hedef: g(12, 9) }]
  ];

  // ---------- ziyaretler: [no, müşteri, tür, plan, gerçekleşme, durum, sonuç / karar, sonraki aksiyon, maliyet €] ----------
  const ZIYARET = [
    ['Z-041', 'GR', 'Saha Ziyareti', g(11, 3), g(11, 3), 'Tamamlandı', 'İlk tanışma; pigment patı için numune istendi', 'N-015 gönderimi', 620], ['Z-042', 'BG', 'Saha Ziyareti', g(11, 6), g(11, 6), 'Tamamlandı', 'Üretim hattı görüldü; plastisol beyaz numunesi kararlaştırıldı', 'N-017 gönderimi', 540],
    ['Z-043', 'RS', 'Saha Ziyareti', g(11, 11), g(11, 11), 'Tamamlandı', 'Fiyat beklentisi yerel üreticiye yakın', 'Teklif T-085', 580], ['Z-044', 'DE', 'Saha Ziyareti', g(11, 13), g(11, 13), 'Tamamlandı', 'Yıllık plan görüşüldü; dijital mürekkep denemesi istendi', 'N-019 numunesi; çapraz satış fırsatı', 910],
    ['Z-045', 'PT', 'Saha Ziyareti', g(11, 18), g(11, 18), 'Tamamlandı', 'N-018 test baskısı birlikte değerlendirildi', 'Teklif T-086', 870], ['Z-046', 'RO', 'Saha Ziyareti', g(11, 25), g(11, 25), 'Tamamlandı', 'Efekt patı için sipariş kararı alındı', 'Sipariş S-1046', 690],
    ['Z-047', 'NL', 'Çevrim İçi Toplantı', g(11, 9), g(11, 9), 'Tamamlandı', 'Numune sonucu görüşüldü', 'Kuruma süresi için AR-GE değerlendirmesi', 0], ['Z-048', 'HU', 'Çevrim İçi Toplantı', g(11, 23), g(11, 23), 'Tamamlandı', 'Teklif koşulları anlatıldı', 'Numune N-022', 0],
    ['Z-049', 'BD', 'Saha Ziyareti', g(11, 15), g(11, 15), 'Tamamlandı', 'Yıllık hacim taahhüdü görüşüldü', 'Sublimasyon mürekkebi teklifi', 1450], ['Z-050', 'MX', 'Saha Ziyareti', g(11, 10), g(11, 10), 'Tamamlandı', 'Şube ziyareti; deneme baskısı planlandı', 'N-025 gönderimi', 380],
    ['Z-051', 'TN', 'Saha Ziyareti', g(11, 20), g(11, 20), 'Tamamlandı', 'Numune onayı sonrası fiyat istendi', 'Teklif T-098', 310], ['Z-052', 'UZ2', 'Saha Ziyareti', g(11, 12), g(11, 12), 'Tamamlandı', 'İlk tanışma', 'N-027 gönderimi', 260], ['Z-053', 'IT', 'Saha Ziyareti', g(11, 17), g(11, 17), 'Tamamlandı', 'Yeni gramaj talebi alındı', 'N-032 numune hazırlığı', 980],
    ['Z-039', 'PT', 'Saha Ziyareti', g(10, 14), g(10, 14), 'Tamamlandı', 'Emprime numunesi için teknik beklenti alındı', 'N-018 talebi', 860], ['Z-040', 'PK', 'Çevrim İçi Toplantı', g(10, 22), g(10, 22), 'Tamamlandı', 'Fiyat itirazı; alım ertelendi', 'Yeni fiyat listesi', 0],
    ['Z-054', 'ES', 'Saha Ziyareti', g(12, 9), null, 'Planlandı', '', 'Yıllık çerçeve anlaşma görüşmesi', 750], ['Z-055', 'US', 'Saha Ziyareti', g(12, 11), null, 'Planlandı', '', 'Stok ve sevkiyat planı', 2100], ['Z-056', 'PL', 'Saha Ziyareti', g(12, 15), null, 'Planlandı', '', 'N-024 sonucu ve yeni sipariş', 640], ['Z-057', 'BG', 'Çevrim İçi Toplantı', g(12, 8), null, 'Planlandı', '', 'T-083 teklif kapanışı', 0]
  ];
  // ---------- müşteri iletişimi: [tarih, müşteri, kanal, muhatap, konu, sonuç, sonraki adım, takip tarihi] ----------
  const ILETISIM = [
    [g(12, 4), 'PT', 'Telefon', 'Rui Almeida', 'S-1042 kalan 400 kg', 'Kalite onayı sonrası çıkış bilgisi verilecek', 'Çıkış teyidi', g(12, 7)], [g(12, 3), 'DE', 'E-posta', 'Klaus Weber', 'T-079 teklif takibi', 'Bütçe onayı bekleniyor', 'Yeniden arama', g(12, 9)],
    [g(12, 3), 'BD', 'WhatsApp', 'Rahim Uddin', 'S-1052 peşin ödeme', 'Ödeme 8 Aralık’ta yapılacak', 'Ödeme teyidi', g(12, 8)], [g(12, 2), 'ES', 'E-posta', 'Marta Soler', 'T-090 teklif', 'Miktar artışı isteniyor', 'Revize teklif', g(12, 9)],
    [g(12, 2), 'IT', 'Telefon', 'Paolo Conti', 'S-1041 palet hasarı', 'Fotoğraflar alındı; teknik destek kaydı açıldı', 'Lojistik incelemesi', g(12, 5)], [g(12, 1), 'MA', 'Telefon', 'Youssef Bennani', 'S-1044 gecikmesi', 'Yeni çıkış tarihi bildirildi', 'Üretim bitiş teyidi', g(12, 4)],
    [g(12, 1), 'EG', 'E-posta', 'Hany Mostafa', 'S-1045 hammadde gecikmesi', 'Gümrük süreci anlatıldı', 'Yeni termin', g(12, 5)], [g(11, 30), 'HU', 'Çevrim İçi Toplantı', 'Gábor Tóth', 'T-087 müzakere', 'Vade 60 gün isteniyor', 'Finans görüşü', g(12, 7)],
    [g(11, 28), 'BG', 'Telefon', 'Ivan Petrov', 'N-017 onayı sonrası sipariş', 'Fiyat revizyonu bekliyor', 'T-083 takibi', g(12, 1)], [g(11, 27), 'GR', 'E-posta', 'Nikos Dimas', 'N-021 test durumu', 'Test bu hafta yapılacak', 'Sonuç takibi', g(12, 5)],
    [g(11, 26), 'US', 'Telefon', 'Mark Ellis', 'Aralık sevkiyat planı', 'S-1055 için 16 Aralık uygun', 'Konteyner teyidi', g(12, 10)], [g(11, 25), 'UZ', 'WhatsApp', 'Aziz Karimov', 'S-1047 yükleme', 'Araç 5 Aralık’ta hazır', 'Yükleme teyidi', g(12, 5)],
    [g(11, 24), 'PT', 'E-posta', 'Rui Almeida', 'Sipariş S-1042', '1.000 kg sipariş onayı alındı', 'Üretim planı', g(11, 26)], [g(11, 20), 'PT', 'E-posta', 'Rui Almeida', 'Teklif T-086', '1.200 kg için teklif gönderildi', 'Teklif takibi', g(11, 24)],
    [g(11, 19), 'PT', 'Telefon', 'Rui Almeida', 'N-018 test sonucu', 'Test onaylandı', 'Teklif hazırlığı', g(11, 20)], [g(11, 18), 'TN', 'Telefon', 'Karim Trabelsi', 'N-020 gönderimi', 'Numune yolda', 'Teslim teyidi', g(11, 21)],
    [g(11, 12), 'PK', 'E-posta', 'Imran Sheikh', 'Yeni fiyat listesi', 'Yanıt gelmedi', 'Yeniden temas', g(12, 2)], [g(10, 20), 'UK', 'Telefon', 'James Carter', 'Yeniden kazanım görüşmesi', 'Yerel tedarikçiyle sözleşme yapmış', 'Mart 2027’de yeniden temas', g(3, 2, 2027)]
  ];
  // ---------- görev ve aksiyonlar: [no, başlık, müşteri, bağlı kayıt, sorumlu, birim, öncelik, son tarih, durum, kapanış, tetikleyen kural] ----------
  const GOREV = [
    ['G-101', 'Onaylı numune için sipariş takibi', 'BG', 'N-017', SK, 'Satış', 'Yüksek', g(12, 1), 'Açık', null, 'Onaylı numunede sipariş yok'], ['G-102', 'Hammadde termin teyidi', 'EG', 'S-1045', 'Satınalma', 'Satınalma', 'Yüksek', g(12, 2), 'Açık', null, 'Üretime alınmadı'],
    ['G-103', 'Teklife yanıt takibi', 'DE', 'T-079', SK, 'Satış', 'Orta', g(11, 28), 'Açık', null, 'Teklife yanıt yok'], ['G-104', 'Geciken tahsilat görüşmesi', 'MA', '', AK, 'Satış', 'Yüksek', g(11, 30), 'Açık', null, 'Geciken tahsilat'],
    ['G-105', 'Revizyon numunesi hazırlığı', 'DE', 'N-019', 'AR-GE', 'AR-GE', 'Orta', g(12, 3), 'Açık', null, 'Revizyon istendi'],
    ['G-106', 'Kalite onayı ve çıkış', 'PT', 'S-1042', 'Kalite Güvence', 'Kalite', 'Yüksek', g(12, 4), 'Açık', null, 'Hazır ürün çıkmadı'], ['G-107', 'Üretim bitiş teyidi', 'MA', 'S-1044', 'Üretim Planlama', 'Üretim', 'Yüksek', g(12, 5), 'Açık', null, 'Üretim gecikti'],
    ['G-108', 'Çıkış tarihi verilmesi', 'GR', 'S-1050', SK, 'Satış', 'Orta', g(12, 7), 'Açık', null, 'Çıkış tarihi yok'], ['G-109', 'Test sonucu takibi', 'GR', 'N-021', SK, 'Satış', 'Orta', g(12, 5), 'Açık', null, 'Teslim edilmiş numunede sonuç yok'],
    ['G-110', 'Peşin ödeme teyidi', 'BD', 'S-1052', 'Finans', 'Finans', 'Orta', g(12, 8), 'Açık', null, 'Çıkış tarihi yok'], ['G-111', 'Teklif geçerlilik hatırlatması', 'HU', 'T-087', SK, 'Satış', 'Düşük', g(12, 7), 'Açık', null, 'Geçerlilik tarihi yaklaştı'],
    ['G-090', 'Numune teslim teyidi', 'PT', 'N-018', SK, 'Satış', 'Orta', g(11, 17), 'Tamamlandı', g(11, 16), 'Teslim teyidi'], ['G-092', 'Teklif hazırlığı', 'PT', 'T-086', SK, 'Satış', 'Yüksek', g(11, 21), 'Tamamlandı', g(11, 20), 'Onaylı numunede sipariş yok'],
    ['G-094', 'Sipariş onayı ve üretim planı', 'PT', 'S-1042', 'Üretim Planlama', 'Planlama', 'Yüksek', g(11, 26), 'Tamamlandı', g(11, 25), 'Çıkış tarihi yok'], ['G-096', 'Cari kart açılışı', 'RO', '', 'Nazlı Erdem', 'Muhasebe', 'Orta', g(11, 27), 'Tamamlandı', g(11, 26), 'Yeni müşteri'],
    ['G-098', 'Efekt patı sevkiyat planı', 'RO', 'S-1046', 'Lojistik', 'Lojistik', 'Orta', g(12, 3), 'Tamamlandı', g(12, 3), 'Hazır ürün çıkmadı']
  ];
  // ---------- fırsatlar: [no, müşteri, ürün, kaynak, aşama, tutar €, olasılık %, beklenen sipariş, sonraki aksiyon, teklif, ek] ----------
  const FIRSAT = [
    ['F-031', 'PT', 'PB', 'Numune', 'Müzakere', 1600, 50, g(1, 20, 2027), 'Kalan 200 kg için sipariş teyidi', 'T-086', {}], ['F-032', 'DE', 'SB', 'Mevcut Müşteri', 'Teklif', 5850, 40, g(12, 18), 'Bütçe onayı sonrası arama', 'T-079', {}],
    ['F-033', 'BG', 'PB', 'Ziyaret', 'Teklif', 2880, 35, g(12, 22), 'Fiyat revizyonu görüşmesi', 'T-083', {}], ['F-034', 'HU', 'SB', 'E-posta', 'Müzakere', 3300, 45, g(1, 12, 2027), 'Vade koşulu için finans görüşü', 'T-087', {}],
    ['F-035', 'ES', 'SB', 'Mevcut Müşteri', 'Teklif', 4550, 60, g(12, 15), 'Revize teklif gönderimi', 'T-090', {}], ['F-036', 'MX', 'PB', 'Şube Ziyareti', 'Numune', 7200, 30, g(2, 10, 2027), 'Deneme baskısı sonucu', 'T-097', {}],
    ['F-037', 'TN', 'PP', 'Şube Ziyareti', 'Müzakere', 6400, 50, g(1, 15, 2027), 'Fiyat ve vade görüşmesi', 'T-098', {}], ['F-038', 'UZ2', 'PB', 'Şube Ziyareti', 'Teklif', 3900, 40, g(1, 25, 2027), 'Numune sonucu ve teklif takibi', 'T-099', {}],
    ['F-039', 'RO', 'EF', 'Mevcut Müşteri', 'Teklif', 4900, 55, g(12, 19), 'İkinci parti için teyit', 'T-103', {}], ['F-040', 'BG', 'SB', 'Ziyaret', 'Teklif', 2400, 30, g(1, 14, 2027), 'Teklif takibi', 'T-104', {}],
    ['F-041', 'CZ', 'DF', 'Fuar', 'Numune', 5000, 20, g(2, 20, 2027), 'N-031 numune gönderimi', '', {}], ['F-042', 'BD2', 'SB', 'Referans', 'İhtiyaç Tespiti', 9000, 15, g(3, 10, 2027), 'N-023 sonucu sonrası teklif', '', {}],
    ['F-043', 'DE', 'KG', 'Çapraz Satış', 'İlk Temas', 12000, 25, g(2, 15, 2027), 'Emprime müşterisinin süblime kâğıt talebi Avrupa Paper temsilcisine atandı', '', { temsilci: BO, capraz: true }],
    ['F-044', 'GR', 'EF', 'Ziyaret', 'Numune', 3600, 35, g(1, 30, 2027), 'N-021 test sonucu', '', {}], ['F-045', 'IT', 'KG', 'Mevcut Müşteri', 'Deneme Siparişi', 8100, 70, g(12, 20), 'Yeni gramaj deneme siparişi', '', {}],
    ['F-020', 'NL', 'DF', 'Web Formu', 'Kaybedildi', 4400, 0, g(11, 20), '', 'T-081', { kayipNeden: 'Fiyat' }], ['F-021', 'RS', 'PP', 'Referans', 'Kaybedildi', 1920, 0, g(11, 25), '', 'T-085', { kayipNeden: 'Rakip Fiyatı' }], ['F-022', 'CZ', 'DF', 'Fuar', 'Kaybedildi', 3150, 0, g(12, 1), '', 'T-089', { kayipNeden: 'Vade Koşulu' }]
  ];
  // ---------- fuarlar, şikâyet / teknik destek, rakipler, hedefler ----------
  const FUAR = [['FU-01', 'FESPA Global Print Expo 2026', 'İspanya', 'Barselona', g(5, 19), g(5, 22), 38000], ['FU-02', 'ITM 2026', 'Türkiye', 'İstanbul', g(6, 9), g(6, 13), 22000], ['FU-03', 'Heimtextil 2026', 'Almanya', 'Frankfurt', g(1, 13), g(1, 16), 31000]];
  const SIKAYET = [
    ['TD-016', 'IT', 'S-1041', 'KG', 'L-2611-07', g(12, 2), 'Palet Hasarı', 'Yüksek', 'Lojistik', g(12, 9), 'Açık', 'Taşıyıcıdan hasar tutanağı istendi', null], ['TD-015', 'DE', 'S-1040', 'SB', 'L-2611-03', g(12, 1), 'Viskozite Farkı', 'Orta', 'Kalite Güvence', g(12, 8), 'İnceleniyor', 'Şahit numune test ediliyor', null],
    ['TD-014', 'US', 'S-0913', 'KG', 'L-2610-11', g(11, 18), 'Kâğıtta Nem', 'Orta', 'Kalite Güvence', g(11, 28), 'Açık', 'Depolama koşulları soruldu', null], ['TD-013', 'BD', 'S-0915', 'SB', 'L-2610-02', g(10, 27), 'Renk Tonu Farkı', 'Orta', 'AR-GE', g(11, 6), 'Kapalı', 'Reçete ayarı yapıldı; müşteri onayladı', g(11, 5)],
    ['TD-012', 'MA', 'S-0916', 'PP', '', g(10, 12), 'Teslimat Gecikmesi', 'Düşük', 'Lojistik', g(10, 20), 'Kapalı', 'Navlun farkı iade edildi', g(10, 19)]
  ];
  const RAKIP = [
    ['Colorex (İtalya)', 'PB', 'Portekiz', 7.6, 'kg', 'CIP Leixões', 'Müşteri teklif kopyası', g(11, 14), ''], ['PrintChem (Almanya)', 'SB', 'Almanya', 6.1, 'kg', 'DAP Münih', 'Distribütör fiyat listesi', g(10, 30), ''],
    ['Yerel Üretici (Sırbistan)', 'PP', 'Sırbistan', 5.8, 'kg', 'EXW Novi Sad', 'Müşteri beyanı', g(11, 12), 'Rakip Fiyatı'], ['InkJet Pro (Hollanda)', 'DF', 'Hollanda', 19.5, 'L', 'DAP Tilburg', 'Müşteri beyanı', g(11, 13), 'Fiyat'],
    ['PaperTrans (Çin)', 'KG', 'ABD', 560, 'palet', 'CIF Savannah', 'Fuar görüşmesi', g(9, 22), ''], ['Dye Masters (Hindistan)', 'SB', 'Bangladeş', 5.9, 'kg', 'CIF Chittagong', 'Müşteri teklif kopyası', g(11, 9), '']
  ];
  // aylık hedefler (€): temsilci × ülke — Aralık toplamı 240.000 €
  const HEDEF_ARA = [[SK, 'Portekiz', 20000], [SK, 'Almanya', 25000], [SK, 'İspanya', 10000], [SK, 'Yunanistan', 8000], [SK, 'Romanya', 7000], [AG, 'Bangladeş', 40000], [BO, 'İtalya', 25000], [BO, 'Polonya', 20000], [EK, 'ABD', 30000], [EK, 'Mısır', 15000], [AK, 'Fas', 20000], [VM, 'Özbekistan', 20000]];
  const HEDEF_CARPAN = { '2026-09': 0.85, '2026-10': 0.9, '2026-11': 0.95, '2026-12': 1 };

  /** kayıtları nesneye çevirir ve Cari Master ile bağlar; cariler = sunucudaki yurtdışı müşteri kartları ({ kod, ad, unvan, ulke, sehir, sirket, faaliyetler … }) */
  function uret(cariler) {
    const cm = {}; (cariler || []).forEach(c => { cm[c.kod] = c; });
    const musteriler = Object.keys(MUSTERI).map(k => { const [kod, ad, unvan, ulke, sehir, sirket, temsilci, grup, durum, kaynak, adayTarih, cariAcilis, ek] = MUSTERI[k], c = kod && cm[kod];
      const m = Object.assign({ id: k, cariKodu: kod, ad, unvan, ulke, sehir, sirket, temsilci, faaliyet: grup, anaGrup: grup === 'Süblime Kağıt' ? 'Kağıt Grubu' : 'Boya Grubu', durum, kaynak, adayTarih, cariAcilis, cariMaster: !!c, temsiliCari: !c }, ek || {});
      m.faaliyetler = [{ anaGrup: m.anaGrup, grup, temsilci, ana: true, baslangic: cariAcilis || adayTarih }].concat((m.ekFaaliyet || []).map(f => ({ anaGrup: f[0], grup: f[1], temsilci: f[2], ana: false, baslangic: g(9, 1) })));
      if (c) { m.ad = c.ad || ad; m.unvan = c.unvan || unvan; m.ulke = c.ulke || ulke; m.sehir = c.sehir || sehir; m.sinif = c.sinif; m.iliski = c.iliski; m.yetkili = c.yetkili || m.yetkili; m.telefon = c.telefon; m.eposta = c.eposta; m.vade = c.vade; m.cariFaaliyetler = c.faaliyetler || []; }
      return m; });
    // Cari Master'da olup temsili kayıtlarda yer almayan yurtdışı müşteriler de listeye girer (işlem kaydı olmadan)
    (cariler || []).filter(c => !musteriler.some(m => m.cariKodu === c.kod)).forEach(c => { const f = (c.faaliyetler || []).find(x => x.ana) || (c.faaliyetler || [])[0] || {};
      musteriler.push({ id: 'C' + c.kod, cariKodu: c.kod, ad: c.ad, unvan: c.unvan, ulke: c.ulke, sehir: c.sehir, sirket: c.sirket, temsilci: f.temsilci || '', faaliyet: f.grup || '', anaGrup: f.anaGrup || '', durum: 'Mevcut', kaynak: 'Cari Master', adayTarih: null, cariAcilis: null, cariMaster: true, temsiliCari: false, sinif: c.sinif, iliski: c.iliski, yetkili: c.yetkili, cariFaaliyetler: c.faaliyetler || [], faaliyetler: (c.faaliyetler || []).map(x => ({ anaGrup: x.anaGrup, grup: x.grup, temsilci: x.temsilci, ana: x.ana, baslangic: x.baslangic })) }); });
    const M = {}; musteriler.forEach(m => { M[m.id] = m; });
    const urun = k => ({ kod: k, ad: URUN[k][0], anaGrup: URUN[k][1], grup: URUN[k][2], birim: URUN[k][3], sinif: URUN[k][4], urunGrup: URUN[k][5], seri: URUN[k][6] });
    const temsilciAl = (mk, uk, ek) => (ek && ek.temsilci) || ((M[mk].faaliyetler.find(f => f.grup === URUN[uk][2]) || {}).temsilci) || M[mk].temsilci;
    const siparisler = SIPARIS.map(([no, tarih, mk, uk, miktar, fiyat, partiler, ek]) => Object.assign({ no, sapNo: 'SO-' + (260000 + parseInt(no.slice(2), 10)), tarih, sapKayit: tarih, musteri: mk, urun: urun(uk), temsilci: temsilciAl(mk, uk, ek), sirket: M[mk].sirket, miktar, birim: URUN[uk][3], fiyat, pb: 'EUR', iptal: 0,
      partiler: partiler.map(([pm, plan, fiili, asama, bekleme], i) => ({ id: i + 1, miktar: pm, plan, ilkPlan: plan, fiili, asama: fiili ? 'Sevk Edildi' : asama || 'Planlamada', bekleme: bekleme || null })) }, ek || {}));
    siparisler.forEach(s => { s.ilkTermin = s.ilkTermin || s.partiler.map(p => p.plan).filter(Boolean).sort().pop() || null; s.terminGecmisi = (s.terminGecmisi || []).map(t => ({ eski: t[0], yeni: t[1], gerekce: t[2], kullanici: t[3], zaman: t[4] }));
      const n = parseInt(s.no.slice(2), 10); s.uretimEmri = 'UE-' + (26000 + n);
      s.partiler.forEach(p => { if (p.fiili) { p.cikisBelgesi = `SVK-${26000 + n}-${p.id}`; p.tasiyici = ['Ekol Lojistik', 'DSV', 'Kuehne+Nagel', 'Arkas'][n % 4]; p.takipNo = `TR${n}${p.id}00${(n * 7) % 97}`; p.teslim = p.fiili < '2026-11-28' ? p.fiili.slice(0, 8) + String(Math.min(28, parseInt(p.fiili.slice(8), 10) + 5)).padStart(2, '0') : null; } }); });
    const teklifler = TEKLIF.map(([no, tarih, mk, uk, miktar, fiyat, durum, ek]) => Object.assign({ no, tarih, musteri: mk, urun: urun(uk), temsilci: temsilciAl(mk, uk, ek), sirket: M[mk].sirket, miktar, birim: URUN[uk][3], fiyat, pb: 'EUR', durum, surum: 1 + ((ek && ek.revizyon) || []).length,
      revizyonlar: ((ek && ek.revizyon) || []).map(r => ({ surum: r[0], tarih: r[1], not: r[2] })), gecerlilik: tarih.slice(0, 5) + String(Math.min(12, parseInt(tarih.slice(5, 7), 10) + 1)).padStart(2, '0') + tarih.slice(7) }, ek || {}));
    const numuneler = NUMUNE.map(([no, mk, uk, miktar, talep, gonderim, teslim, durum, sonucTarih, geriBildirim, takip, ek]) => Object.assign({ no, musteri: mk, urun: urun(uk), temsilci: temsilciAl(mk, uk, ek), sirket: M[mk].sirket, miktar, birim: URUN[uk][3] === 'palet' ? 'top' : URUN[uk][3], talep, gonderim, teslim, durum, sonucTarih, geriBildirim, takip, surum: 1, argeSorumlu: ['Deniz Aksoy', 'Onur Çetin'][parseInt(no.slice(2), 10) % 2], maliyet: 35 + (parseInt(no.slice(2), 10) % 5) * 12 }, ek || {}));
    const D = { kesim: KESIM, pb: 'EUR', temsili: true, temsilciler: Object.keys(UNVAN).map(ad => ({ ad, unvan: UNVAN[ad] })), musteriler, siparisler, teklifler, numuneler,
      ziyaretler: ZIYARET.map(([no, mk, tur, plan, tarih, durum, sonuc, sonraki, maliyet]) => ({ no, musteri: mk, temsilci: M[mk].temsilci, tur, plan, tarih, durum, sonuc, sonraki, maliyet })),
      iletisimler: ILETISIM.map(([tarih, mk, kanal, muhatap, konu, sonuc, sonraki, takip], i) => ({ no: 'I-' + String(200 - i), tarih, musteri: mk, temsilci: M[mk].temsilci, kanal, muhatap, konu, sonuc, sonraki, takip })),
      gorevler: GOREV.map(([no, baslik, mk, bagli, sorumlu, birim, oncelik, sonTarih, durum, kapanis, kural]) => ({ no, baslik, musteri: mk, bagli, sorumlu, birim, oncelik, sonTarih, durum, kapanis, kural })),
      firsatlar: FIRSAT.map(([no, mk, uk, kaynak, asama, tutar, olasilik, beklenen, sonraki, teklif, ek]) => Object.assign({ no, musteri: mk, urun: urun(uk), temsilci: temsilciAl(mk, uk, ek), kaynak, asama, tutar, olasilik, beklenen, sonraki, teklif }, ek || {})),
      fuarlar: FUAR.map(([no, ad, ulke, sehir, bas, bit, maliyet]) => ({ no, ad, ulke, sehir, bas, bit, maliyet })),
      sikayetler: SIKAYET.map(([no, mk, siparis, uk, lot, bildirim, konu, oncelik, sorumlu, hedef, durum, cozum, kapanis]) => ({ no, musteri: mk, siparis, urun: urun(uk), lot, bildirim, konu, oncelik, sorumlu, hedef, durum, cozum, kapanis, temsilci: M[mk].temsilci })),
      rakipler: RAKIP.map(([rakip, uk, ulke, fiyat, birim, teslim, kaynak, tarih, kayip]) => ({ rakip, urun: urun(uk), ulke, fiyat, birim, teslim, kaynak, tarih, kayip })),
      hedefler: Object.keys(HEDEF_CARPAN).flatMap(ay => HEDEF_ARA.map(([temsilci, ulke, tutar]) => ({ ay, temsilci, ulke, tutar: Math.round(tutar * HEDEF_CARPAN[ay] / 100) * 100 }))) };
    return D;
  }
  window.YdCrmOrnek = { uret, KESIM };
})();
