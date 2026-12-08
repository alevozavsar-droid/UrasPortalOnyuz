using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Net;
using System.Text;

namespace WebApplication3.Data
{
    /// <summary>
    /// OTOMATİK FATURA GİRİŞİ › QNB FATURALARI — ÖRNEK VERİ (7 Ara 2026).
    /// Kullanıcı: "işlem ikonlarına tıkladığımda fatura inceleme şeklinde açılmalı … işlem ikonlarını çalışır hale getir".
    /// Bu depoda QNB / SAP bağlantısı yok (Rapor87Controller soyulmuş kopya); simgelerin her yolu denenebilsin diye
    /// her durumdan en az bir fatura içeren KÜÇÜK, UYDURMA bir liste tutulur: SAP'de var (eşleşen / uyuşmayan / mükerrer),
    /// SAP'de yok (aktarılabilir), satıcının carisi yok, irsaliyesi SAP'de işlenmemiş, hizmet faturası, ticari red.
    /// Firma adları ve tutarlar GERÇEK DEĞİL. Durum değişiklikleri (cari aç, irsaliyeyi işle, SAP'ye kaydet) yalnız bellekte tutulur;
    /// uygulama yeniden başlayınca liste ilk hâline döner.
    /// </summary>
    public static class QnbFaturaOrnek
    {
        public class Kalem
        {
            public string SapKod, SapAd, Metin, Birim = "Adet", Hesap, HesapAd;
            public decimal Miktar, Fiyat, Kdv = 20;
            public decimal Tutar => Math.Round(Miktar * Fiyat, 2);
        }

        public class Fatura
        {
            public string Ettn, No, Satici, Vkn, Adres, Tur = "Kalem", Para = "TRY", Durum = "TİCARİ FATURA", IrsaliyeNo, CardCode, Not;
            public int GunOnce;
            public bool IrsaliyeSapta, SapVar, Iptal;
            public int SapAdet;
            public decimal SapKdv, SapToplam;
            public List<Kalem> Kalemler = new List<Kalem>();
            // 7 Ara 2026 — temsilci onayı: Asama "" (henüz gönderilmedi) | "Onayda" | "Red"
            public string Temsilci, Asama = "";
            public List<(DateTime Zaman, string Kim, string Olay)> Gecmis = new List<(DateTime, string, string)>();
            public DateTime Tarih => DateTime.Today.AddDays(-GunOnce);
            public decimal Ara => Kalemler.Sum(k => k.Tutar);
            public decimal KdvToplam => Kalemler.Sum(k => Math.Round(k.Tutar * k.Kdv / 100, 2));
            public decimal Genel => Ara + KdvToplam;
            // 7 Ara 2026 — döviz (kullanıcı: "faturada yazan kura göre TL karşılığı, yoksa fatura tarihindeki Merkez Bankası kuru"): FaturaKur = belgede yazan kur (0 = yazmıyor).
            public decimal FaturaKur;
            public bool Dovizli => Para != "TRY" && Para != "TL";
            // Kur seçimi (pencereden): "" = otomatik (faturada yazan, yoksa TCMB) | "TCMB" | "Anlasilan" (elle girilen, ElleKur)
            public string KurSecim = ""; public decimal ElleKur;
            public string KurTipi => !Dovizli ? "" : KurSecim == "Anlasilan" && ElleKur > 0 ? "Anlasilan" : KurSecim == "TCMB" || FaturaKur <= 0 ? "TCMB" : "Fatura";
            public decimal TcmbKur => Dovizli ? TahsilatOrnek.KurOto(Para, Tarih) : 1m;
            public decimal Kur => !Dovizli ? 1m : KurTipi == "Anlasilan" ? ElleKur : KurTipi == "Fatura" ? FaturaKur : TcmbKur;
            public string KurKaynak => !Dovizli ? "" : KurTipi == "Anlasilan" ? "Anlaşılan Kur (Elle Girildi)" : KurTipi == "Fatura" ? "Faturada Yazan Kur" : "TCMB · " + Tarih.ToString("dd.MM.yyyy");
            public decimal TlKarsilik => Math.Round(Genel * Kur, 2);
        }

        static readonly object Kilit = new object();
        static List<Fatura> _liste;
        static int _cariSayac = 900, _mgSayac = 3100;

        static Kalem K(string kod, string ad, string metin, decimal miktar, string birim, decimal fiyat, decimal kdv = 20) => new Kalem { SapKod = kod, SapAd = ad, Metin = metin, Miktar = miktar, Birim = birim, Fiyat = fiyat, Kdv = kdv };
        static Kalem H(string hesap, string hesapAd, string metin, decimal fiyat, decimal kdv = 20) => new Kalem { Hesap = hesap, HesapAd = hesapAd, Metin = metin, Miktar = 1, Birim = "Adet", Fiyat = fiyat, Kdv = kdv };

        static Fatura F(int sira, string no, int gunOnce, string satici, string vkn, string adres, string tur, params Kalem[] kalemler)
        {
            var f = new Fatura { Ettn = $"0000{sira:0000}-2026-4a10-9c{sira:00}-0102030405{sira:00}", No = no, GunOnce = gunOnce, Satici = satici, Vkn = vkn, Adres = adres, Tur = tur };
            f.Kalemler.AddRange(kalemler);
            return f;
        }

        static List<Fatura> Kur()
        {
            var l = new List<Fatura>();
            Fatura f;

            // 1) SAP'de var, tam eşleşiyor
            f = F(1, "BRK2026000002348", 26, "BORA KİMYA SANAYİ A.Ş.", "1234567001", "Organize Sanayi Bölgesi 4. Cad. No: 12 Gebze / Kocaeli", "Kalem",
                K("HM.KS.25", "Kostik Soda 25 Kg", "KOSTİK SODA 25 KG", 400, "Adet", 410m), K("HM.SA.30", "Sülfürik Asit 30 Kg", "SÜLFÜRİK ASİT 30 KG", 120, "Adet", 285.50m));
            f.CardCode = "T0101"; f.IrsaliyeNo = "BRI2026000001877"; f.IrsaliyeSapta = true; f.SapVar = true; f.SapAdet = 1; f.SapKdv = f.KdvToplam; f.SapToplam = f.Genel; l.Add(f);

            // 2) SAP'de var, toplam uyuşmuyor (kuruş farkı) → anahtar simgesiyle düzeltilir
            f = F(2, "DNZ2026000009778", 13, "DENİZ BOYA KİMYA LTD. ŞTİ.", "1234567002", "Sanayi Mah. Boya Sok. No: 7 Tuzla / İstanbul", "Kalem",
                K("HM.PG.20", "Pigment Mavi 20 Kg", "PIGMENT MAVİ 20 KG", 60, "Adet", 3394.59m));
            f.CardCode = "T0102"; f.IrsaliyeNo = "DNI2026000004410"; f.IrsaliyeSapta = true; f.SapVar = true; f.SapAdet = 1; f.SapKdv = f.KdvToplam; f.SapToplam = f.Genel + 0.11m; l.Add(f);

            // 3) SAP'de var, mükerrer
            f = F(3, "TRS2026000000345", 17, "TOROS AMBALAJ SAN. VE TİC. LTD. ŞTİ.", "1234567003", "Ambalaj Sanayi Sitesi B Blok No: 3 Mersin", "Kalem",
                K("AM.KL.50", "Koli 50 x 40 x 30 Cm", "KOLİ 50X40X30 CM", 5000, "Adet", 18.75m));
            f.CardCode = "T0103"; f.IrsaliyeNo = "TRI2026000000912"; f.IrsaliyeSapta = true; f.SapVar = true; f.SapAdet = 2; f.SapKdv = f.KdvToplam; f.SapToplam = f.Genel; l.Add(f);

            // 4) SAP'de yok — cari var, irsaliye işlenmiş → doğrudan aktarılabilir
            f = F(4, "MRM2026000006393", 6, "MARMARA TEKSTİL BOYA A.Ş.", "1234567004", "Boyacılar Cad. No: 41 Çerkezköy / Tekirdağ", "Kalem",
                K("HM.DM.20", "Dm 10 Clear 20 Kg", "DM 10 CLEAR 20 KG", 45, "Adet", 2120.40m), K("HM.SW.40", "S 20 White 40 Kg", "S 20 WHITE 40 KG", 30, "Adet", 2043.90m));
            f.CardCode = "T0104"; f.IrsaliyeNo = "MRI2026000002982"; f.IrsaliyeSapta = true; f.Para = "EUR"; f.FaturaKur = Math.Round(TahsilatOrnek.KurOto("EUR", f.Tarih) * 1.0015m, 4); l.Add(f);   // dövizli, kur faturada yazıyor

            // 5) SAP'de yok — SATICININ CARİSİ YOK → "belgeden cari aç"
            f = F(5, "KRD2026000000500", 7, "KARADENİZ EMPRİME SAN. LTD. ŞTİ.", "1234567005", "15 Temmuz Mah. Atölyeler Sok. No: 93 Bağcılar / İstanbul", "Kalem",
                K("", "", "ORANGE KG 5 KG ZDHC LEVEL3", 1, "Adet", 2769.85m));
            f.Not = "İrsaliye yerine geçer."; l.Add(f);

            // 6) SAP'de yok — İRSALİYESİ SAP'DE İŞLENMEMİŞ → "önce mal girişi"
            f = F(6, "KZY2026000020798", 11, "KUZEY PETROL ÜRÜNLERİ A.Ş.", "1234567006", "Liman Yolu 2. Km Dilovası / Kocaeli", "Kalem",
                K("HM.IP.200", "İzopropil Alkol 200 Lt", "İZOPROPİL ALKOL 200 LT", 12, "Adet", 9450m));
            f.CardCode = "T0106"; f.IrsaliyeNo = "KZI2026000015400"; f.IrsaliyeSapta = false; f.Para = "USD"; l.Add(f);   // dövizli, faturada kur yok → TCMB

            // 7) SAP'de yok — sözlükteki örnek ürün (standart ayrıştırma görülsün)
            f = F(7, "ATL2026000003913", 7, "ATLAS GIDA PAZARLAMA LTD. ŞTİ.", "1234567007", "Toptancılar Sitesi C 14 Bayrampaşa / İstanbul", "Kalem",
                K("", "", "LİPTON EARLY GREY ÇAY 1000 GR", 12, "Adet", 245.50m), K("", "", "ŞEKER 5 KG", 6, "Adet", 189.90m, 1));
            f.CardCode = "T0107"; l.Add(f);

            // 8) SAP'de yok — hizmet (haberleşme)
            f = F(8, "A162026010288723", 7, "EGE İLETİŞİM HİZMETLERİ A.Ş.", "1234567008", "Kordon Boyu No: 120 Konak / İzmir", "Hizmet",
                H("770.01.003", "Haberleşme Giderleri", "KURUMSAL İNTERNET HİZMET BEDELİ KASIM 2026", 1345m));
            f.CardCode = "T0108"; f.Durum = "TEMEL FATURA"; l.Add(f);

            // 9) SAP'de yok — hizmet (gümrük müşavirliği)
            f = F(9, "ANL2026000006552", 3, "ANADOLU LOJİSTİK A.Ş.", "1234567009", "Gümrük Yolu No: 5 Halkalı / İstanbul", "Hizmet",
                H("760.02.001", "İhracat Giderleri", "GÜMRÜK MÜŞAVİRLİK HİZMET BEDELİ", 3095m), H("760.02.004", "Ordino Ve Liman Giderleri", "ORDİNO BEDELİ", 619m));
            f.CardCode = "T0109"; l.Add(f);

            // 10) SAP'de yok — cari yok + irsaliye işlenmemiş (iki engel birlikte)
            f = F(10, "YLD2026000000900", 5, "YILDIZ DİJİTAL BASKI LTD. ŞTİ.", "1234567010", "Matbaacılar Sitesi 3. Cad. No: 22 Topkapı / İstanbul", "Kalem",
                K("", "", "TRANSFER KAĞIDI 100 GR 160 CM", 40, "Top", 665.21m));
            f.IrsaliyeNo = "YLI2026000000388"; f.IrsaliyeSapta = false; l.Add(f);

            // 11) Ticari red — aktarılmaz
            f = F(11, "MAV2026000021193", 9, "MAVİ ÖRME KUMAŞ SAN. TİC. A.Ş.", "1234567011", "Örmeciler Cad. No: 8 Merter / İstanbul", "Kalem",
                K("", "", "SÜPREM KUMAŞ 30/1 PENYE", 850, "Kg", 146.45m, 10));
            f.CardCode = "T0111"; f.Durum = "TİCARİ RED"; f.Iptal = true; l.Add(f);

            // 12) SAP'de var, eşleşiyor — hizmet
            f = F(12, "EGM2026000012617", 20, "EGE MAKROSEL AMBALAJ A.Ş.", "1234567012", "Kemalpaşa OSB 12. Sok. No: 4 İzmir", "Hizmet",
                H("770.03.002", "Bakım Onarım Giderleri", "MAKİNE BAKIM HİZMETİ", 3937.88m));
            f.CardCode = "T0112"; f.SapVar = true; f.SapAdet = 1; f.SapKdv = f.KdvToplam; f.SapToplam = f.Genel; l.Add(f);

            return l.OrderByDescending(x => x.Tarih).ToList();
        }

        static List<Fatura> Liste { get { lock (Kilit) { return _liste ?? (_liste = Kur()); } } }
        public static Fatura Bul(string ettn) => Liste.FirstOrDefault(f => f.Ettn == ettn);
        public static Fatura BulNo(string no) => Liste.FirstOrDefault(f => string.Equals(f.No, (no ?? "").Trim(), StringComparison.OrdinalIgnoreCase));

        /// <summary>Liste yanıtı (ekrandaki betiğin beklediği alanlar + tur, cariVarMi).</summary>
        public static object ListeYaniti(string bas, string bit)
        {
            DateTime b = DateTime.TryParse(bas, CultureInfo.InvariantCulture, DateTimeStyles.None, out var x) ? x : DateTime.MinValue;
            DateTime s = DateTime.TryParse(bit, CultureInfo.InvariantCulture, DateTimeStyles.None, out var y) ? y : DateTime.MaxValue;
            lock (Kilit)
            {
                return Liste.Where(f => f.Tarih >= b && f.Tarih <= s).Select(f => new
                {
                    belgeNo = f.No, belgeTarihi = f.Tarih, saticiUnvan = f.Satici, ettn = f.Ettn, qnbToplamTutar = f.Genel, paraBirimi = f.Para, vknTckn = f.Vkn,
                    faturaDurumu = f.Durum, iptalMi = f.Iptal, sapteVarMi = f.SapVar, mukerrerMi = f.SapAdet > 1, sapFaturaSayisi = f.SapAdet,
                    sapKdvTutari = f.SapVar ? f.SapKdv : (decimal?)null, sapToplamTutar = f.SapVar ? f.SapToplam : (decimal?)null, sapParaBirimi = f.Para, sapBelgeTarihi = f.SapVar ? f.Tarih : (DateTime?)null,
                    tur = f.Tur, cariVarMi = f.CardCode != null, dovizli = f.Dovizli, kur = f.Kur, kurKaynak = f.KurKaynak, tlKarsilik = f.TlKarsilik, kurTipi = f.KurTipi,
                    temsilci = f.Temsilci ?? "", asamaNo = AsamaNo(f), asamaAd = AsamaAd(f), red = f.Asama == "Red", engel = Engel(f) ?? "",
                    gecmis = f.Gecmis.Select(g => new { zaman = g.Zaman.ToString("dd.MM.yyyy HH:mm"), kim = g.Kim, olay = g.Olay }).ToList()
                }).ToList();
            }
        }

        public static object Detay(string ettn)
        {
            var f = Bul(ettn);
            if (f == null) return new { success = false };
            return new { success = true, kdvTutari = f.KdvToplam, irsaliyeNo = f.IrsaliyeNo ?? "", irsaliyeSaptaVarMi = f.IrsaliyeSapta, faturaTipi = "SATIS", gercekDurum = f.Durum, isIptal = f.Iptal };
        }

        public static object Durum(string ettn)
        {
            var f = Bul(ettn);
            if (f == null) return new { success = false, message = "Fatura bulunamadı." };
            return new { success = true, status = f.Durum, gibStatusKodu = f.Iptal ? "1163" : "1300", gibStatusAciklama = f.Durum, iptalMi = f.Iptal, message = "" };
        }

        /// <summary>İnceleme / aktarım penceresinin taslağı.</summary>
        public static object Taslak(string ettn)
        {
            var f = Bul(ettn);
            if (f == null) return null;
            string gun(DateTime t) => t.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
            bool hizmet = f.Tur == "Hizmet";
            lock (Kilit)
            {
                return new
                {
                    ettn = f.Ettn, belgeNo = f.No, faturaTipi = "SATIS", docType = hizmet ? "Service" : "Item", tur = f.Tur,
                    belgeTarihi = gun(f.Tarih), kayitTarihi = gun(f.Tarih), vadeTarihi = gun(f.Tarih.AddDays(30)),
                    saticiVkn = f.Vkn, saticiUnvan = f.Satici, cardCode = f.CardCode ?? "", cardName = f.CardCode != null ? f.Satici : "", cariBulunmaYontemi = f.CardCode != null ? "VKN" : "",
                    dovizli = f.Dovizli, kur = f.Kur, kurKaynak = f.KurKaynak, tlKarsilik = f.TlKarsilik, kurTipi = f.KurTipi, faturaKur = f.FaturaKur, tcmbKur = f.TcmbKur,
                    cariVarMi = f.CardCode != null, temsilci = f.Temsilci ?? "", asamaNo = AsamaNo(f), asamaAd = AsamaAd(f),
                    irsaliyeNo = f.IrsaliyeNo ?? "", irsaliyeVarMi = f.IrsaliyeNo != null, irsaliyeSaptaVarMi = f.IrsaliyeSapta,
                    paraBirimi = f.Para, araToplam = f.Ara, kdvToplam = f.KdvToplam, genelToplam = f.Genel, varsayilanIslemTipi = "R",
                    sapteVarMi = f.SapVar, sapKdvTutari = f.SapKdv, sapToplamTutar = f.SapToplam, sapFaturaSayisi = f.SapAdet, iptalMi = f.Iptal, faturaDurumu = f.Durum,
                    ihracatDosyalar = new object[0], ithalatDosyalar = new string[0],
                    satirlar = f.Kalemler.Select(k => new
                    {
                        urunKodu = hizmet ? "" : (k.SapKod ?? ""), urunAdi = k.Metin, miktar = k.Miktar, birimFiyat = k.Fiyat, kdvOrani = k.Kdv, kdvKodu = "P01", satirToplami = k.Tutar, kaynak = "QNB",
                        onerilenItemKodu = hizmet ? "" : (k.SapKod ?? ""), onerilenItemAdi = k.SapAd ?? "",
                        digerOnerilenItemler = new object[0],
                        onerilenHesaplar = hizmet ? new[] { new { hesapKodu = k.Hesap, hesapAdi = k.HesapAd } } : new[] { new { hesapKodu = "", hesapAdi = "" } }.Take(0).ToArray()
                    }).ToList(),
                    gecmisHizmetSatirlari = new object[0]
                };
            }
        }

        /// <summary>Belgeden cari aç: satıcı unvanı / VKN ile yeni cari kodu verir.</summary>
        public static string CariAc(string ettn, out string mesaj, out string kod)
        {
            kod = null; mesaj = null;
            lock (Kilit)
            {
                var f = Bul(ettn);
                if (f == null) return "Fatura bulunamadı.";
                if (f.CardCode != null) { kod = f.CardCode; mesaj = "Satıcının carisi zaten açık: " + f.CardCode; return null; }
                kod = f.CardCode = "T0" + (++_cariSayac);
                // aynı satıcının öbür faturaları da bu cariyi kullanır
                foreach (var d in Liste.Where(x => x.Vkn == f.Vkn)) d.CardCode = kod;
                mesaj = $"{f.Satici} için {kod} kodlu cari açıldı (VKN {f.Vkn}).";
                return null;
            }
        }

        /// <summary>İrsaliyeyi işle: SAP mal girişi yapılmış sayılır.</summary>
        public static string IrsaliyeIsle(string ettn, out string mesaj)
        {
            mesaj = null;
            lock (Kilit)
            {
                var f = Bul(ettn);
                if (f == null) return "Fatura bulunamadı.";
                if (f.IrsaliyeNo == null) return "Faturaya bağlı irsaliye yok.";
                if (f.CardCode == null) return "Önce satıcının carisi açılmalı.";
                if (f.IrsaliyeSapta) { mesaj = "İrsaliye zaten işlenmiş."; return null; }
                f.IrsaliyeSapta = true;
                mesaj = $"{f.IrsaliyeNo} numaralı irsaliye mal girişi olarak işlendi (MG {++_mgSayac}).";
                return null;
            }
        }

        /// <summary>SAP'ye kaydet / SAP kaydını güncelle: fatura SAP'de var ve tutarları QNB ile aynı sayılır.</summary>
        public static string Kaydet(string no, string cariKod, out string mesaj, string kim = "")
        {
            mesaj = null;
            lock (Kilit)
            {
                var f = BulNo(no);
                if (f == null) return "Fatura bulunamadı: " + no;
                if (f.Iptal) return "İptal / red edilmiş fatura aktarılamaz.";
                if (f.CardCode == null) return "Satıcının SAP'de carisi yok; önce belgeden cari açılmalı.";
                if (f.Tur == "Kalem" && f.IrsaliyeNo != null && !f.IrsaliyeSapta) return $"Önce mal girişi yapılmalı: irsaliye {f.IrsaliyeNo} SAP'de işlenmemiş.";
                bool guncelleme = f.SapVar;
                f.SapVar = true; f.SapAdet = 1; f.SapKdv = f.KdvToplam; f.SapToplam = f.Genel; f.Asama = "";
                f.Gecmis.Add((DateTime.Now, kim ?? "", guncelleme ? "SAP kaydı pencereden güncellendi" : "Pencereden SAP'ye kaydedildi (temsilci onayı beklenmeden)"));
                mesaj = guncelleme ? $"{f.No} numaralı faturanın SAP kaydı güncellendi; tutarlar QNB ile eşleşti." : $"{f.No} numaralı fatura SAP'ye kaydedildi.";
                return null;
            }
        }

        // ---------------- temsilci · toplu SAP işleme · temsilci onayı · aşama takibi (7 Ara 2026) ----------------
        // Kullanıcı: "temsilci sütunu eklenip kolaylıkla ilk sayfadan seçilebilsin, toplu SAP işleme olsun; tümünü seçtim SAP işle dedim temsilcinin onayına düşsün,
        // temsilcisi onaylarsa fatura sisteme işlensin; bu rapor sayfasından da faturanın hangi aşamada olduğunu takip edebilelim."
        // Aşamalar: 1 Temsilci Bekliyor → 2 İşleme Hazır → 3 Temsilci Onayında → 4 SAP'ye İşlendi (−1 İptal / Red). Temsilciler: portalın satınalmacıları (AlimOnayOrnek.Satinalmacilar).
        public static List<string> Temsilciler => AlimOnayOrnek.Satinalmacilar.Select(s => s.Ad).ToList();
        static int AsamaNo(Fatura f) => f.Iptal ? -1 : f.SapVar ? 4 : f.Asama == "Onayda" ? 3 : !string.IsNullOrEmpty(f.Temsilci) ? 2 : 1;
        static string AsamaAd(Fatura f) => f.Iptal ? "İptal / Red" : f.SapVar ? "SAP'ye İşlendi" : f.Asama == "Onayda" ? "Temsilci Onayında" : f.Asama == "Red" ? "Temsilci Reddetti" : !string.IsNullOrEmpty(f.Temsilci) ? "İşleme Hazır" : "Temsilci Bekliyor";
        /// <summary>Toplu işlemeye engel (yoksa null). Toplu işlemde satır eşlemesi sistemin önerisiyle yapılır; önerisi olmayan fatura pencereden aktarılır.</summary>
        static string Engel(Fatura f)
        {
            if (f.Iptal || f.SapVar) return null;
            if (string.IsNullOrEmpty(f.Temsilci)) return "Temsilci seçilmemiş";
            if (f.CardCode == null) return "Satıcının SAP'de carisi yok";
            if (f.Tur == "Kalem" && f.IrsaliyeNo != null && !f.IrsaliyeSapta) return "İrsaliye " + f.IrsaliyeNo + " işlenmemiş (önce mal girişi)";
            if (f.Tur == "Kalem" && f.Kalemler.Any(k => string.IsNullOrEmpty(k.SapKod))) return "Kalem kodu eşleşmeyen satır var (pencereden aktarılmalı)";
            return null;
        }
        static List<Fatura> Sec(string ettnler) => (ettnler ?? "").Split(new[] { ',' }, StringSplitOptions.RemoveEmptyEntries).Select(e => Bul(e.Trim())).Where(f => f != null).Distinct().ToList();

        public static string TemsilciAta(string ettnler, string temsilci, string kim)
        {
            temsilci = (temsilci ?? "").Trim();
            if (temsilci != "" && !Temsilciler.Contains(temsilci)) return "Hata: temsilci listede yok.";
            lock (Kilit)
            {
                int a = 0, atlanan = 0;
                foreach (var f in Sec(ettnler))
                {
                    if (f.Iptal || f.SapVar || f.Asama == "Onayda") { atlanan++; continue; }
                    if ((f.Temsilci ?? "") == temsilci) continue;
                    f.Temsilci = temsilci == "" ? null : temsilci; if (f.Asama == "Red") f.Asama = "";
                    f.Gecmis.Add((DateTime.Now, kim, temsilci == "" ? "Temsilci kaldırıldı" : "Temsilci atandı: " + temsilci)); a++;
                }
                return a + " faturanın temsilcisi güncellendi." + (atlanan > 0 ? " " + atlanan + " fatura atlandı (onayda, SAP'de ya da iptal)." : "");
            }
        }

        public static string OnayaGonder(string ettnler, string kim)
        {
            lock (Kilit)
            {
                int a = 0; var olmayan = new List<string>();
                foreach (var f in Sec(ettnler))
                {
                    if (f.Iptal || f.SapVar) { olmayan.Add(f.No + ": " + (f.Iptal ? "iptal / red" : "zaten SAP'de")); continue; }
                    if (f.Asama == "Onayda") { olmayan.Add(f.No + ": zaten temsilci onayında"); continue; }
                    string e = Engel(f);
                    if (e != null) { olmayan.Add(f.No + ": " + e); continue; }
                    f.Asama = "Onayda"; f.Gecmis.Add((DateTime.Now, kim, "SAP'ye işlenmek üzere " + f.Temsilci + " onayına gönderildi")); a++;
                }
                return a + " fatura temsilci onayına gönderildi." + (olmayan.Count > 0 ? "\n\n" + olmayan.Count + " fatura gönderilemedi:\n• " + string.Join("\n• ", olmayan) : "");
            }
        }

        public static string Onayla(string ettnler, string kim)
        {
            lock (Kilit)
            {
                int a = 0, atlanan = 0;
                foreach (var f in Sec(ettnler))
                {
                    if (f.Asama != "Onayda" || f.SapVar || f.Iptal) { atlanan++; continue; }
                    string kimden = kim == f.Temsilci ? kim : kim + " (" + f.Temsilci + " adına)";
                    f.Gecmis.Add((DateTime.Now, kimden, "Temsilci onayı verildi"));
                    f.Asama = ""; f.SapVar = true; f.SapAdet = 1; f.SapKdv = f.KdvToplam; f.SapToplam = f.Genel;
                    f.Gecmis.Add((DateTime.Now, "Sistem", "Fatura SAP'ye işlendi")); a++;
                }
                return a + " fatura onaylandı ve SAP'ye işlendi." + (atlanan > 0 ? " " + atlanan + " fatura onayda olmadığı için atlandı." : "");
            }
        }

        public static string Reddet(string ettnler, string neden, string kim)
        {
            neden = (neden ?? "").Trim();
            lock (Kilit)
            {
                int a = 0;
                foreach (var f in Sec(ettnler))
                {
                    if (f.Asama != "Onayda") continue;
                    string kimden = kim == f.Temsilci ? kim : kim + " (" + f.Temsilci + " adına)";
                    f.Asama = "Red"; f.Gecmis.Add((DateTime.Now, kimden, "Temsilci reddetti" + (neden != "" ? ": " + neden : ""))); a++;
                }
                return a + " fatura reddedildi; SAP'ye işlenmedi.";
            }
        }

        // ---------------- kur bilgisi (7 Ara 2026) ----------------
        // Kullanıcı: "faturanın kur bilgilerini işlemek için; döviz birimi seçilince TCMB otomatik gelsin, faturada yazan varsa o da otomatik gelsin veya manuel girilsin (anlaşılan)".
        public static readonly string[] ParaBirimleri = { "TRY", "USD", "EUR" };
        public static decimal TcmbKuru(string pb, DateTime tarih) => pb == "TRY" || pb == "TL" ? 1m : TahsilatOrnek.KurOto(pb, tarih);
        public static string KurKaydet(string ettn, string pb, string kaynak, decimal kur, string kim, out string mesaj)
        {
            mesaj = null;
            lock (Kilit)
            {
                var f = Bul(ettn);
                if (f == null) return "Fatura bulunamadı.";
                if (!ParaBirimleri.Contains(pb)) return "Döviz birimi tanımlı değil.";
                if (f.SapVar && pb != f.Para) return "SAP'ye işlenmiş faturanın döviz birimi değiştirilemez.";
                if (kaynak == "Anlasilan" && kur <= 0) return "Anlaşılan kur sıfırdan büyük olmalı.";
                if (kaynak == "Fatura" && (f.FaturaKur <= 0 || pb == "TRY")) return "Faturada yazan bir kur yok.";
                string onceki = f.Para + (f.Dovizli ? " · " + f.Kur.ToString("N4", new CultureInfo("tr-TR")) + " (" + f.KurKaynak + ")" : "");
                f.Para = pb; f.KurSecim = kaynak == "Anlasilan" ? "Anlasilan" : kaynak == "TCMB" ? "TCMB" : ""; f.ElleKur = kaynak == "Anlasilan" ? Math.Round(kur, 4) : 0;
                string yeni = f.Para + (f.Dovizli ? " · " + f.Kur.ToString("N4", new CultureInfo("tr-TR")) + " (" + f.KurKaynak + ")" : "");
                if (onceki != yeni) f.Gecmis.Add((DateTime.Now, kim, "Kur bilgisi: " + onceki + " → " + yeni));
                mesaj = "Kur bilgisi kaydedildi: " + yeni;
                return null;
            }
        }

        // ---------------- fatura görüntüsü (e-Fatura düzeninde, örnek) ----------------
        static string E(string s) => WebUtility.HtmlEncode(s ?? "");
        static string P(decimal d) => d.ToString("N2", new CultureInfo("tr-TR"));

        public static string Goruntu(string ettn)
        {
            var f = Bul(ettn);
            if (f == null) return "<html><body style='font-family:Arial;padding:24px;color:#64748b'>Fatura bulunamadı.</body></html>";
            var sb = new StringBuilder();
            sb.Append("<!DOCTYPE html><html lang='tr'><head><meta charset='utf-8'><style>");
            sb.Append("body{font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#111;margin:18px 20px}table{border-collapse:collapse}.ust{display:flex;justify-content:space-between;gap:16px;align-items:flex-start}");
            sb.Append(".taraf{border-top:2px solid #111;border-bottom:2px solid #111;padding:6px 0;margin-bottom:8px;width:300px;line-height:1.45}.taraf b{font-size:11.5px}");
            sb.Append(".gib{width:74px;height:74px;border:3px solid #c81e1e;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#c81e1e;font-weight:700;font-size:22px;margin:0 auto 4px}");
            sb.Append(".orta{text-align:center;font-weight:700}.bilgi td{border:1px solid #111;padding:3px 6px}.bilgi td:first-child{font-weight:700;background:#f1f1f1}");
            sb.Append(".kalem{width:100%;margin-top:14px}.kalem th,.kalem td{border:1px solid #111;padding:4px 5px;text-align:left}.kalem th{background:#f1f1f1}.kalem td.s{text-align:right;white-space:nowrap}");
            sb.Append(".top{margin:10px 0 0 auto}.top td{border:1px solid #111;padding:4px 8px}.top td:first-child{font-weight:700;background:#f1f1f1;width:210px}.top td:last-child{text-align:right;width:120px}");
            sb.Append(".not{border:1px solid #111;padding:6px;margin-top:12px;line-height:1.5}.ornek{position:fixed;top:6px;right:10px;font-size:9px;color:#94a3b8;letter-spacing:.06em}");
            sb.Append("</style></head><body><div class='ornek'>ÖRNEK GÖRÜNTÜ</div>");
            sb.Append("<div class='ust'><div>");
            sb.Append($"<div class='taraf'><b>{E(f.Satici)}</b><br>Adres: {E(f.Adres)}<br>VKN: {E(f.Vkn)}<br>Vergi Dairesi: Büyük Mükellefler</div>");
            sb.Append("<div class='taraf'><b>SELVİ KİMYA (ÖRNEK ALICI)</b><br>Adres: Sanayi Cad. No: 14 İstanbul<br>VKN: 7600000000</div>");
            sb.Append("</div><div class='orta'><div class='gib'>GİB</div>e-Fatura</div><div>");
            sb.Append("<table class='bilgi'>");
            sb.Append("<tr><td>Özelleştirme No</td><td>TR1.2</td></tr>");
            sb.Append($"<tr><td>Senaryo</td><td>{E(f.Durum.Contains("TEMEL") ? "TEMELFATURA" : "TICARIFATURA")}</td></tr>");
            sb.Append("<tr><td>Fatura Tipi</td><td>SATIS</td></tr>");
            sb.Append($"<tr><td>Fatura No</td><td>{E(f.No)}</td></tr>");
            sb.Append($"<tr><td>Fatura Tarihi</td><td>{f.Tarih:dd-MM-yyyy}</td></tr>");
            if (f.IrsaliyeNo != null) sb.Append($"<tr><td>İrsaliye No</td><td>{E(f.IrsaliyeNo)}</td></tr>");
            sb.Append("</table></div></div>");
            sb.Append($"<div style='margin-top:10px'><b>ETTN:</b> {E(f.Ettn)}</div>");
            sb.Append("<table class='kalem'><tr><th>#</th><th>Mal / Hizmet</th><th>Miktar</th><th>Birim Fiyat</th><th>KDV Oranı</th><th>KDV Tutarı</th><th>Tutar</th></tr>");
            int i = 0;
            foreach (var k in f.Kalemler)
                sb.Append($"<tr><td>{++i}</td><td>{E(k.Metin)}</td><td class='s'>{k.Miktar:0.###} {E(k.Birim)}</td><td class='s'>{P(k.Fiyat)} {E(f.Para)}</td><td class='s'>%{k.Kdv:0.##}</td><td class='s'>{P(Math.Round(k.Tutar * k.Kdv / 100, 2))} {E(f.Para)}</td><td class='s'>{P(k.Tutar)} {E(f.Para)}</td></tr>");
            sb.Append("</table><table class='top'>");
            sb.Append($"<tr><td>Mal Hizmet Toplam Tutarı</td><td>{P(f.Ara)} {E(f.Para)}</td></tr>");
            foreach (var g in f.Kalemler.GroupBy(k => k.Kdv).OrderBy(g => g.Key))
                sb.Append($"<tr><td>Hesaplanan KDV (%{g.Key:0.##})</td><td>{P(g.Sum(k => Math.Round(k.Tutar * k.Kdv / 100, 2)))} {E(f.Para)}</td></tr>");
            sb.Append($"<tr><td>Vergiler Dahil Toplam Tutar</td><td>{P(f.Genel)} {E(f.Para)}</td></tr>");
            sb.Append($"<tr><td>Ödenecek Tutar</td><td><b>{P(f.Genel)} {E(f.Para)}</b></td></tr>");
            if (f.Dovizli && f.FaturaKur > 0) sb.Append($"<tr><td>Döviz Kuru</td><td>{f.FaturaKur.ToString("N4", new CultureInfo("tr-TR"))}</td></tr><tr><td>TL Karşılığı</td><td>{P(f.TlKarsilik)} TRY</td></tr>");
            sb.Append("</table>");
            if (!string.IsNullOrEmpty(f.Not)) sb.Append($"<div class='not'><b>Fatura Açıklaması:</b><br>{E(f.Not)}</div>");
            sb.Append("</body></html>");
            return sb.ToString();
        }
    }
}
