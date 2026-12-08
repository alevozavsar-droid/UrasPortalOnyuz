// ============================================================
// ŞİRKETLER ARASI OTOMATİK FATURALANDIRMA (7 Ara 2026) — kullanıcının "Selvi Kimya – Uras Kimya Otomatik Faturalandırma Süreci" metnine göre.
// Otomatik Fatura Girişi'nde (Data/FaturaGirisKayit.cs) kaydedilen gelen faturanın "Şirketler Arası Faturalandırma = Evet" kalemleri için:
//   Hizmet Yansıtma  → faturayı alan şirket karşı grup şirketine YANSITMA faturası keser (kâr marjı yok, maliyet aynen yansır)
//   Hammadde Satışı  → alış maliyeti + kâr marjı ile SATIŞ faturası keser
// Bir fatura × fatura edilecek şirket × işlem türü × faturalandırma tarihi = bir İŞLEM (SaIslem). Aynı faturanın kalemleri farklı tür / marj / şirket alabilir.
// Akış: Onay Bekliyor → (onay) → [tarih ilerideyse Faturalandırma Bekliyor] → Fatura Oluşturuldu → Karşı Şirkete Kaydedildi → Tamamlandı; denetim takılırsa Hatalı İşlem; iptal → İptal Edildi (ters kayıt).
// Kâr marjı önceliği: Fatura Satırı (elle, yetkili) › Stok Kartı › Hammadde Grubu › Tedarikçi › Şirket.
// DİKKAT — portalda SAP ve e-Fatura bağlantısı YOK: fatura numarası, muhasebe fişi, stok ve cari hareketleri PORTAL KAYDI olarak üretilir (hiçbir yere gönderilmez);
// e-Fatura alanı "Gönderilmedi" kalır. Hesap kodları varsayılandır (Finans Tanımları sekmesinden değiştirilir). Tutarlar faturanın para birimindedir (kur çevrimi yok).
// ============================================================
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;

namespace WebApplication3.Data
{
    public static partial class FaturaGirisKayit
    {
        public const string TurHizmet = "Hizmet Yansıtma", TurHammadde = "Hammadde Satışı";
        public static readonly string[] SaTurleri = { TurHizmet, TurHammadde };
        public const string TeslimDepo = "Kaynak Depodan", TeslimDogrudan = "Doğrudan Karşı Şirkete";
        public static readonly string[] SaTeslimler = { TeslimDepo, TeslimDogrudan };
        public const string DBekliyor = "Faturalandırma Bekliyor", DOnay = "Onay Bekliyor", DFatura = "Fatura Oluşturuldu", DKarsi = "Karşı Şirkete Kaydedildi", DTamam = "Tamamlandı", DHata = "Hatalı İşlem", DIptal = "İptal Edildi";
        public static readonly string[] SaDurumlar = { DBekliyor, DOnay, DFatura, DKarsi, DTamam, DHata, DIptal };
        /// <summary>Öncelik sırasıyla (ilk bulunan uygulanır).</summary>
        public static readonly string[] MarjDuzeyleri = { "Stok Kartı", "Hammadde Grubu", "Tedarikçi", "Şirket" };

        public class Marj
        {
            public int Id { get; set; }
            public string Duzey { get; set; }
            /// <summary>Stok Kartı: standart ürün kodu · Hammadde Grubu: "Ana Grup › Alt Grup" ya da yalnız ana grup · Tedarikçi: ad · Şirket: fatura edilecek şirket.</summary>
            public string Anahtar { get; set; }
            public decimal Oran { get; set; }
            public string Giren { get; set; }
            public DateTime Zaman { get; set; }
        }

        public class SaAyar
        {
            public bool OnayGerekli { get; set; } = true;
            /// <summary>Boşsa oturum açan herkes onaylar.</summary>
            public List<string> Onaycilar { get; set; } = new List<string>();
            /// <summary>Boşsa herkes kâr marjını satırda elle değiştirebilir.</summary>
            public List<string> MarjYetkilileri { get; set; } = new List<string>();
            public decimal KdvHizmet { get; set; } = 20m;
            public decimal KdvHammadde { get; set; } = 20m;
            public string HammaddeStok { get; set; } = "150";
            public string HizmetGider { get; set; } = "770";
            public string IndirilecekKdv { get; set; } = "191";
            public string Saticilar { get; set; } = "320";
            public string Alicilar { get; set; } = "120";
            public string HammaddeSatis { get; set; } = "600";
            public string YansitmaGelir { get; set; } = "602";
            public string HesaplananKdv { get; set; } = "391";
            public string SatisMaliyet { get; set; } = "621";
            public string Guncelleyen { get; set; }
            public DateTime? Zaman { get; set; }
        }

        public static readonly (string Alan, string Ad)[] HesapAlanlari =
        {
            ("HammaddeStok", "Hammadde Stok Hesabı"), ("HizmetGider", "Hizmet Gider Hesabı"), ("IndirilecekKdv", "İndirilecek KDV"), ("Saticilar", "Satıcılar"), ("Alicilar", "Alıcılar"),
            ("HammaddeSatis", "Hammadde Satış Geliri"), ("YansitmaGelir", "Yansıtma Geliri"), ("HesaplananKdv", "Hesaplanan KDV"), ("SatisMaliyet", "Satışların Maliyeti"),
        };

        public class FisSatir { public string Hesap { get; set; } public string HesapAdi { get; set; } public string Aciklama { get; set; } public decimal Borc { get; set; } public decimal Alacak { get; set; } }
        public class Fis { public string No { get; set; } public string Sirket { get; set; } public string Tur { get; set; } public string Tarih { get; set; } public string Grup { get; set; } public bool Ters { get; set; } public List<FisSatir> Satirlar { get; set; } = new List<FisSatir>(); }
        public class StokHareket { public string Sirket { get; set; } public string Yon { get; set; } public string KartKod { get; set; } public string Ad { get; set; } public decimal Miktar { get; set; } public string Birim { get; set; } public decimal BirimMaliyet { get; set; } public string Aciklama { get; set; } public string Grup { get; set; } public bool Ters { get; set; } }
        public class CariHareket { public string Sirket { get; set; } public string Cari { get; set; } public string Belge { get; set; } public decimal Borc { get; set; } public decimal Alacak { get; set; } public string Aciklama { get; set; } public string Grup { get; set; } public bool Ters { get; set; } }
        public class Olay { public DateTime Zaman { get; set; } public string Kisi { get; set; } public string Metin { get; set; } }

        public class SaSatir
        {
            /// <summary>Faturadaki kalem sırası (0'dan).</summary>
            public int Sira { get; set; }
            public string KartKod { get; set; } public string Ad { get; set; }
            /// <summary>Faturadaki (alınan) miktar ve faturalandırılan miktar.</summary>
            public decimal AlisMiktar { get; set; } public decimal Miktar { get; set; } public string Birim { get; set; }
            public decimal Maliyet { get; set; } public decimal AlisKdv { get; set; }
            public decimal Marj { get; set; } public string MarjKaynak { get; set; }
            public decimal SatisFiyat { get; set; } public decimal Tutar { get; set; } public decimal Kdv { get; set; } public decimal KdvTutar { get; set; } public decimal MaliyetTutar { get; set; } public decimal Kar { get; set; }
            public string Teslim { get; set; }
        }

        public class SaIslem
        {
            public int Id { get; set; }
            public int FaturaId { get; set; } public string FaturaNo { get; set; } public string FaturaTarihi { get; set; } public string Tedarikci { get; set; }
            /// <summary>Faturalayan (gelen faturayı alan) ve fatura edilen şirket.</summary>
            public string Kaynak { get; set; } public string Hedef { get; set; }
            public string Tur { get; set; } public string Tarih { get; set; } public string ParaBirimi { get; set; }
            public string Durum { get; set; }
            public List<SaSatir> Satirlar { get; set; } = new List<SaSatir>();
            public decimal MaliyetToplam { get; set; } public decimal Tutar { get; set; } public decimal KdvToplam { get; set; } public decimal GenelToplam { get; set; } public decimal Kar { get; set; }
            public string SatisFaturaNo { get; set; } public string KarsiKayitNo { get; set; } public string AlisKayitNo { get; set; } public string EFatura { get; set; }
            public List<Fis> Fisler { get; set; } = new List<Fis>();
            public List<StokHareket> StokHareketleri { get; set; } = new List<StokHareket>();
            public List<CariHareket> CariHareketler { get; set; } = new List<CariHareket>();
            public List<Olay> Gecmis { get; set; } = new List<Olay>();
            public string Hata { get; set; }
            public string Olusturan { get; set; } public DateTime Zaman { get; set; }
            public string Onaylayan { get; set; } public DateTime? OnayZamani { get; set; }
        }

        public class IslemIstek { public int Id { get; set; } public string Islem { get; set; } public string Not { get; set; } }

        static readonly CultureInfo Inv = CultureInfo.InvariantCulture;
        static void Gunluk(SaIslem i, string kisi, string metin) => i.Gecmis.Add(new Olay { Zaman = DateTime.Now, Kisi = kisi, Metin = metin });
        static bool Listede(List<string> l, string kisi) => l == null || l.Count == 0 || l.Any(x => Sade(x) == Sade(kisi));
        static bool Aktif(SaIslem i) => i.Durum != DIptal;

        // ---------- kâr marjı ----------
        static (decimal? Oran, string Kaynak) MarjBul(Depo_ d, string kartKod, string anaGrup, string altGrup, string tedarikci, string hedef)
        {
            foreach (string duzey in MarjDuzeyleri)
            {
                Marj m = null;
                if (duzey == "Stok Kartı") m = d.Marjlar.FirstOrDefault(x => x.Duzey == duzey && x.Anahtar == kartKod);
                else if (duzey == "Hammadde Grubu") m = d.Marjlar.FirstOrDefault(x => x.Duzey == duzey && Sade(x.Anahtar) == Sade(anaGrup + " " + altGrup)) ?? d.Marjlar.FirstOrDefault(x => x.Duzey == duzey && Sade(x.Anahtar) == Sade(anaGrup));
                else if (duzey == "Tedarikçi") m = d.Marjlar.FirstOrDefault(x => x.Duzey == duzey && Sade(x.Anahtar) == Sade(tedarikci));
                else m = d.Marjlar.FirstOrDefault(x => x.Duzey == duzey && x.Anahtar == hedef);
                if (m != null) return (m.Oran, duzey + ": " + m.Anahtar);
            }
            return (null, null);
        }

        public static string MarjKaydet(Marj g, string kisi)
        {
            if (g == null) return "Kayıt okunamadı.";
            if (!MarjDuzeyleri.Contains(g.Duzey)) return "Düzey seçilmeli.";
            string anahtar = Kirp(g.Anahtar, 120); if (anahtar == "") return g.Duzey + " seçilmeli.";
            if (g.Oran < 0 || g.Oran > 1000) return "Kâr marjı 0 ile 1000 arasında olmalı.";
            lock (Kilit)
            {
                var d = Yukle();
                if (g.Duzey == "Şirket" && !CekAkibetOrnek.GrupSirketleri.Contains(anahtar)) return "Şirket listeden seçilmeli.";
                if (g.Duzey == "Stok Kartı" && !d.Kartlar.Any(k => k.Kod == anahtar)) return "Stok kartı Standart Ürün Kartları'nda bulunamadı.";
                var m = d.Marjlar.FirstOrDefault(x => x.Duzey == g.Duzey && Sade(x.Anahtar) == Sade(anahtar));
                if (m == null) d.Marjlar.Add(m = new Marj { Id = d.Marjlar.Count == 0 ? 1 : d.Marjlar.Max(x => x.Id) + 1, Duzey = g.Duzey, Anahtar = anahtar });
                m.Oran = Math.Round(g.Oran, 2); m.Giren = kisi; m.Zaman = DateTime.Now;
                Yaz(); return null;
            }
        }

        public static string MarjSil(SilIstek g)
        {
            lock (Kilit) { var d = Yukle(); if (d.Marjlar.RemoveAll(x => x.Id == (g?.Id ?? 0)) == 0) return "Tanım bulunamadı."; Yaz(); return null; }
        }

        public static string AyarKaydet(SaAyar g, string kisi)
        {
            if (g == null) return "Tanımlar okunamadı.";
            if (!KdvOranlari.Contains(g.KdvHizmet) || !KdvOranlari.Contains(g.KdvHammadde)) return "KDV oranı tanınmadı.";
            foreach (var (alan, ad) in HesapAlanlari)
            {
                string v = Kirp((string)typeof(SaAyar).GetProperty(alan).GetValue(g), 20);
                if (v == "") return ad + " boş bırakılamaz.";
                typeof(SaAyar).GetProperty(alan).SetValue(g, v);
            }
            g.Onaycilar = (g.Onaycilar ?? new List<string>()).Select(x => Kirp(x, 60)).Where(x => x != "").Distinct().ToList();
            g.MarjYetkilileri = (g.MarjYetkilileri ?? new List<string>()).Select(x => Kirp(x, 60)).Where(x => x != "").Distinct().ToList();
            g.Guncelleyen = kisi; g.Zaman = DateTime.Now;
            lock (Kilit) { var d = Yukle(); d.Ayar = g; Yaz(); return null; }
        }

        // ---------- fatura kaydı sırasında ----------
        /// <summary>Kalemin şirketler arası alanlarını denetler ve kayda (k) yazar; hata iletisi döner. Depoyu değiştirmez.</summary>
        static string SaSatirHazirla(Depo_ d, Satir k, Satir s, string sirket, string tedarikci, DateTime faturaTarihi, string kisi, string yer)
        {
            k.SaFatura = s.SaFatura;
            if (!s.SaFatura) return null;
            string hedef = Kirp(s.SaSirket, 80), tur = Kirp(s.SaTur, 30);
            if (!CekAkibetOrnek.GrupSirketleri.Contains(hedef)) return yer + "fatura edilecek şirket seçilmeli.";
            if (hedef == sirket) return yer + "fatura edilecek şirket, faturayı alan şirketle aynı olamaz.";
            if (!SaTurleri.Contains(tur)) return yer + "işlem türü seçilmeli (Hizmet Yansıtma / Hammadde Satışı).";
            decimal mik = s.SaMiktar ?? k.Miktar;
            if (mik <= 0 || mik > k.Miktar) return yer + "faturalandırılacak miktar 0'dan büyük olmalı ve fatura miktarını (" + Sayi(k.Miktar) + ") aşmamalı.";
            decimal marj; string kaynak; bool elle = false;
            if (tur == TurHizmet) { marj = 0; kaynak = "Yansıtma (Marjsız)"; }
            else if (s.SaMarjElle)
            {
                if (!s.SaMarj.HasValue || s.SaMarj < 0 || s.SaMarj > 1000) return yer + "kâr marjı 0 ile 1000 arasında olmalı.";
                if (!Listede(d.Ayar.MarjYetkilileri, kisi)) return yer + "kâr marjını satırda değiştirme yetkiniz yok (Finans Tanımları › Marj Değiştirme Yetkilileri).";
                marj = Math.Round(s.SaMarj.Value, 2); kaynak = "Fatura Satırı"; elle = true;
            }
            else
            {
                var (oran, nereden) = MarjBul(d, k.KartKod, k.AnaGrup, k.AltGrup, tedarikci, hedef);
                if (!oran.HasValue) return yer + "kâr marjı tanımı bulunamadı; satıra marj girin ya da Kâr Marjı Tanımları'na ekleyin.";
                marj = oran.Value; kaynak = nereden;
            }
            decimal kdv = s.SaKdv ?? (tur == TurHizmet ? d.Ayar.KdvHizmet : d.Ayar.KdvHammadde);
            if (!KdvOranlari.Contains(kdv)) return yer + "satış KDV oranı tanınmadı.";
            DateTime tarih = faturaTarihi;
            if (!string.IsNullOrWhiteSpace(s.SaTarih) && !DateTime.TryParseExact(s.SaTarih.Trim(), "yyyy-MM-dd", Inv, DateTimeStyles.None, out tarih)) return yer + "faturalandırma tarihi geçersiz.";
            if (tarih < faturaTarihi) return yer + "faturalandırma tarihi fatura tarihinden önce olamaz.";
            k.SaSirket = hedef; k.SaTur = tur; k.SaMiktar = Math.Round(mik, 3); k.SaMarj = marj; k.SaMarjElle = elle; k.SaMarjKaynak = kaynak; k.SaKdv = kdv; k.SaTarih = tarih.ToString("yyyy-MM-dd", Inv);
            k.SaTeslim = tur == TurHammadde ? (s.SaTeslim == TeslimDogrudan ? TeslimDogrudan : TeslimDepo) : "";
            k.SaSatisFiyat = Math.Round(k.BirimFiyat * (1 + marj / 100m), 4, MidpointRounding.AwayFromZero);
            k.SaTutar = Math.Round(k.SaMiktar.Value * k.SaSatisFiyat, 2, MidpointRounding.AwayFromZero);
            return null;
        }

        static SaIslem IslemKur(Depo_ d, Fatura f, string hedef, string tur, string tarih, IEnumerable<int> siralar, string kisi)
        {
            var i = new SaIslem { Id = d.Islemler.Count == 0 ? 1 : d.Islemler.Max(x => x.Id) + 1, FaturaId = f.Id, FaturaNo = f.FaturaNo, FaturaTarihi = f.Tarih, Tedarikci = f.Tedarikci, Kaynak = f.Sirket, Hedef = hedef, Tur = tur, Tarih = tarih, ParaBirimi = f.ParaBirimi, Olusturan = kisi, Zaman = DateTime.Now };
            foreach (int n in siralar)
            {
                var s = f.Satirlar[n]; decimal mik = s.SaMiktar ?? s.Miktar, maliyetTutar = Math.Round(mik * s.BirimFiyat, 2, MidpointRounding.AwayFromZero);
                i.Satirlar.Add(new SaSatir
                {
                    Sira = n, KartKod = s.KartKod, Ad = s.StandartAd, AlisMiktar = s.Miktar, Miktar = mik, Birim = s.Birim, Maliyet = s.BirimFiyat, AlisKdv = s.Kdv, Marj = s.SaMarj ?? 0, MarjKaynak = s.SaMarjKaynak, SatisFiyat = s.SaSatisFiyat, Tutar = s.SaTutar,
                    Kdv = s.SaKdv ?? 0, KdvTutar = Math.Round(s.SaTutar * (s.SaKdv ?? 0) / 100m, 2, MidpointRounding.AwayFromZero), MaliyetTutar = maliyetTutar, Kar = s.SaTutar - maliyetTutar, Teslim = s.SaTeslim
                });
            }
            i.MaliyetToplam = i.Satirlar.Sum(x => x.MaliyetTutar); i.Tutar = i.Satirlar.Sum(x => x.Tutar); i.KdvToplam = i.Satirlar.Sum(x => x.KdvTutar); i.GenelToplam = i.Tutar + i.KdvToplam; i.Kar = i.Tutar - i.MaliyetToplam;
            d.Islemler.Add(i);
            Gunluk(i, kisi, $"İşlem açıldı: {f.FaturaNo} faturasının {i.Satirlar.Count} kalemi · {i.Kaynak} → {i.Hedef} · {tur}.");
            if (d.Ayar.OnayGerekli) { i.Durum = DOnay; Gunluk(i, kisi, "Onay bekleniyor."); }
            else Calistir(d, i, kisi);
            return i;
        }

        /// <summary>Fatura kaydedildikten sonra: şirketler arası kalemler işleme dönüşür. Dönen değer: açılan işlem sayısı.</summary>
        static int SaFaturaKaydedildi(Depo_ d, Fatura f, string kisi)
        {
            AlisTersle(d, f.Id, kisi, "Fatura yeniden kaydedildi");
            int n = 0;
            foreach (var g in f.Satirlar.Select((s, i) => (s, i)).Where(x => x.s.SaFatura).GroupBy(x => (x.s.SaSirket, x.s.SaTur, x.s.SaTarih)))
            { IslemKur(d, f, g.Key.SaSirket, g.Key.SaTur, g.Key.SaTarih, g.Select(x => x.i), kisi); n++; }
            return n;
        }

        static string SaAktifIslemHata(Depo_ d, int faturaId)
        {
            var a = d.Islemler.Where(x => x.FaturaId == faturaId && Aktif(x)).ToList();
            return a.Count == 0 ? null : $"Bu faturaya bağlı {a.Count} şirketler arası işlem var (SA-{a[0].Id:0000}); önce Şirketler Arası Takip'ten iptal edilmeli.";
        }

        // ---------- belge üretimi ----------
        static string HesapAdi(string alan) => HesapAlanlari.First(x => x.Alan == alan).Ad;
        static FisSatir FS(SaAyar a, string alan, string aciklama, decimal borc, decimal alacak) => new FisSatir { Hesap = (string)typeof(SaAyar).GetProperty(alan).GetValue(a), HesapAdi = HesapAdi(alan), Aciklama = aciklama, Borc = borc, Alacak = alacak };
        static string Onek(string sirket) { string s = Sade(sirket).Replace(" ", ""); return (s + "XXX").Substring(0, 3); }

        static void Calistir(Depo_ d, SaIslem i, string kisi)
        {
            i.Hata = null;
            DateTime.TryParseExact(i.Tarih, "yyyy-MM-dd", Inv, DateTimeStyles.None, out var tarih);
            if (tarih.Date > DateTime.Today) { i.Durum = DBekliyor; Gunluk(i, kisi, $"Faturalandırma tarihi {tarih:dd.MM.yyyy}: o gün kendiliğinden faturalanır."); return; }
            // --- sistem kontrolleri
            string hata = null; var a = d.Ayar;
            var f = d.Faturalar.FirstOrDefault(x => x.Id == i.FaturaId);
            if (f == null) hata = "Orijinal alış faturası bulunamadı.";
            else if (i.Kaynak == i.Hedef) hata = "Faturalayan ve fatura edilen şirket aynı.";
            else if (d.Islemler.Any(x => x != i && Aktif(x) && x.FaturaId == i.FaturaId && x.Satirlar.Any(s => i.Satirlar.Any(y => y.Sira == s.Sira)))) hata = "Mükerrer: aynı fatura kalemi için başka bir açık işlem var.";
            else if (HesapAlanlari.Any(h => string.IsNullOrWhiteSpace((string)typeof(SaAyar).GetProperty(h.Alan).GetValue(a)))) hata = "Muhasebe hesap tanımı eksik (Finans Tanımları).";
            else if (i.Satirlar.Any(s => s.Miktar <= 0 || s.Miktar > s.AlisMiktar)) hata = "Faturalandırılacak miktar fatura miktarını aşıyor.";
            if (hata != null) { i.Durum = DHata; i.Hata = hata; Gunluk(i, kisi, "Hatalı işlem: " + hata); return; }

            bool hammadde = i.Tur == TurHammadde; string no = $"SA-{i.Id:0000}";
            // 1) faturalayan şirket: alış faturası kaydı (ilgili kalemlerin tamamı) — önceki iptal edilmiş işlemden devredilmediyse
            if (!i.Fisler.Any(x => x.Grup == "alis"))
            {
                decimal alis = 0, alisKdv = 0;
                foreach (var s in i.Satirlar) { decimal t = Math.Round(s.AlisMiktar * s.Maliyet, 2, MidpointRounding.AwayFromZero); alis += t; alisKdv += Math.Round(t * s.AlisKdv / 100m, 2, MidpointRounding.AwayFromZero); }
                i.AlisKayitNo = no + "-A";
                i.Fisler.Add(new Fis { No = i.AlisKayitNo, Sirket = i.Kaynak, Tur = "Alış Faturası Kaydı", Tarih = i.FaturaTarihi, Grup = "alis", Satirlar = {
                    FS(a, hammadde ? "HammaddeStok" : "HizmetGider", $"{i.Tedarikci} · {i.FaturaNo}", alis, 0), FS(a, "IndirilecekKdv", $"{i.FaturaNo} KDV", alisKdv, 0), FS(a, "Saticilar", i.Tedarikci, 0, alis + alisKdv) } });
                i.CariHareketler.Add(new CariHareket { Sirket = i.Kaynak, Cari = i.Tedarikci, Belge = i.FaturaNo, Alacak = alis + alisKdv, Aciklama = "Alış Faturası", Grup = "alis" });
                if (hammadde) foreach (var s in i.Satirlar)
                {
                    decimal giris = s.Teslim == TeslimDogrudan ? s.AlisMiktar - s.Miktar : s.AlisMiktar;
                    if (giris > 0) i.StokHareketleri.Add(new StokHareket { Sirket = i.Kaynak, Yon = "Giriş", KartKod = s.KartKod, Ad = s.Ad, Miktar = giris, Birim = s.Birim, BirimMaliyet = s.Maliyet, Aciklama = "Alış · " + i.FaturaNo, Grup = "alis" });
                }
            }
            // 2) faturalayan şirket: satış / yansıtma faturası
            if (string.IsNullOrEmpty(i.SatisFaturaNo)) { d.SaSayac++; i.SatisFaturaNo = $"{Onek(i.Kaynak)}{tarih.Year}{d.SaSayac:000000000}"; }
            i.EFatura = "Gönderilmedi · E-Fatura Bağlantısı Yok";
            i.Fisler.Add(new Fis { No = no + "-S", Sirket = i.Kaynak, Tur = hammadde ? "Satış Faturası" : "Yansıtma Faturası", Tarih = i.Tarih, Grup = "sa", Satirlar = {
                FS(a, "Alicilar", i.Hedef, i.GenelToplam, 0), FS(a, hammadde ? "HammaddeSatis" : "YansitmaGelir", i.SatisFaturaNo, 0, i.Tutar), FS(a, "HesaplananKdv", i.SatisFaturaNo + " KDV", 0, i.KdvToplam) } });
            i.CariHareketler.Add(new CariHareket { Sirket = i.Kaynak, Cari = i.Hedef, Belge = i.SatisFaturaNo, Borc = i.GenelToplam, Aciklama = hammadde ? "Satış Faturası" : "Yansıtma Faturası", Grup = "sa" });
            if (hammadde)
            {
                i.Fisler.Add(new Fis { No = no + "-M", Sirket = i.Kaynak, Tur = "Satış Maliyeti", Tarih = i.Tarih, Grup = "sa", Satirlar = { FS(a, "SatisMaliyet", i.SatisFaturaNo, i.MaliyetToplam, 0), FS(a, "HammaddeStok", i.SatisFaturaNo, 0, i.MaliyetToplam) } });
                foreach (var s in i.Satirlar.Where(x => x.Teslim != TeslimDogrudan))
                    i.StokHareketleri.Add(new StokHareket { Sirket = i.Kaynak, Yon = "Çıkış", KartKod = s.KartKod, Ad = s.Ad, Miktar = s.Miktar, Birim = s.Birim, BirimMaliyet = s.Maliyet, Aciklama = "Satış · " + i.SatisFaturaNo, Grup = "sa" });
            }
            i.Durum = DFatura; Gunluk(i, kisi, $"{(hammadde ? "Satış" : "Yansıtma")} faturası oluşturuldu: {i.SatisFaturaNo} (portal kaydı; e-Fatura gönderilmedi).");
            // 3) fatura edilen şirket: alış faturası kaydı
            i.KarsiKayitNo = no + "-K";
            i.Fisler.Add(new Fis { No = i.KarsiKayitNo, Sirket = i.Hedef, Tur = "Alış Faturası Kaydı", Tarih = i.Tarih, Grup = "sa", Satirlar = {
                FS(a, hammadde ? "HammaddeStok" : "HizmetGider", $"{i.Kaynak} · {i.SatisFaturaNo}", i.Tutar, 0), FS(a, "IndirilecekKdv", i.SatisFaturaNo + " KDV", i.KdvToplam, 0), FS(a, "Saticilar", i.Kaynak, 0, i.GenelToplam) } });
            i.CariHareketler.Add(new CariHareket { Sirket = i.Hedef, Cari = i.Kaynak, Belge = i.SatisFaturaNo, Alacak = i.GenelToplam, Aciklama = "Alış Faturası", Grup = "sa" });
            if (hammadde) foreach (var s in i.Satirlar)
                i.StokHareketleri.Add(new StokHareket { Sirket = i.Hedef, Yon = "Giriş", KartKod = s.KartKod, Ad = s.Ad, Miktar = s.Miktar, Birim = s.Birim, BirimMaliyet = s.SatisFiyat, Aciklama = "Alış · " + i.SatisFaturaNo, Grup = "sa" });
            i.Durum = DKarsi; Gunluk(i, kisi, $"{i.Hedef} alış faturası kaydı oluşturuldu: {i.KarsiKayitNo}.");
            i.Durum = DTamam; Gunluk(i, kisi, $"Tamamlandı: {i.Fisler.Count(x => !x.Ters)} muhasebe fişi, {i.CariHareketler.Count(x => !x.Ters)} cari hareket, {i.StokHareketleri.Count(x => !x.Ters)} stok hareketi.");
        }

        /// <summary>Bir belge kümesinin ("sa" ya da "alis") ters kayıtlarını ekler.</summary>
        static int Tersle(SaIslem i, string grup)
        {
            int n = 0;
            foreach (var f in i.Fisler.Where(x => x.Grup == grup && !x.Ters && !i.Fisler.Any(y => y.Ters && y.No == x.No + "-T")).ToList())
            { i.Fisler.Add(new Fis { No = f.No + "-T", Sirket = f.Sirket, Tur = f.Tur + " · Ters Kayıt", Tarih = DateTime.Today.ToString("yyyy-MM-dd", Inv), Grup = grup, Ters = true, Satirlar = f.Satirlar.Select(s => new FisSatir { Hesap = s.Hesap, HesapAdi = s.HesapAdi, Aciklama = s.Aciklama, Borc = s.Alacak, Alacak = s.Borc }).ToList() }); n++; }
            if (n == 0) return 0;
            foreach (var c in i.CariHareketler.Where(x => x.Grup == grup && !x.Ters).ToList()) i.CariHareketler.Add(new CariHareket { Sirket = c.Sirket, Cari = c.Cari, Belge = c.Belge, Borc = c.Alacak, Alacak = c.Borc, Aciklama = c.Aciklama + " · İptal", Grup = grup, Ters = true });
            foreach (var s in i.StokHareketleri.Where(x => x.Grup == grup && !x.Ters).ToList()) i.StokHareketleri.Add(new StokHareket { Sirket = s.Sirket, Yon = s.Yon == "Giriş" ? "Çıkış" : "Giriş", KartKod = s.KartKod, Ad = s.Ad, Miktar = s.Miktar, Birim = s.Birim, BirimMaliyet = s.BirimMaliyet, Aciklama = s.Aciklama + " · İptal", Grup = grup, Ters = true });
            return n;
        }

        /// <summary>Fatura silinince / yeniden kaydedilince: iptal edilmiş işlemlerde kalan alış kayıtları da ters çevrilir.</summary>
        static void AlisTersle(Depo_ d, int faturaId, string kisi, string neden)
        {
            foreach (var i in d.Islemler.Where(x => x.FaturaId == faturaId && x.Durum == DIptal)) if (Tersle(i, "alis") > 0) Gunluk(i, kisi, neden + ": alış faturası kaydı ters çevrildi.");
        }

        static void SaBekleyenleriCalistir(Depo_ d)
        {
            bool degisti = false;
            foreach (var i in d.Islemler.Where(x => x.Durum == DBekliyor && string.CompareOrdinal(x.Tarih, DateTime.Today.ToString("yyyy-MM-dd", Inv)) <= 0).ToList()) { Calistir(d, i, "Sistem"); degisti = true; }
            if (degisti) Yaz();
        }

        public static string IslemYap(IslemIstek g, string kisi, out string mesaj)
        {
            mesaj = null;
            lock (Kilit)
            {
                var d = Yukle(); var i = d.Islemler.FirstOrDefault(x => x.Id == (g?.Id ?? 0)); if (i == null) return "İşlem bulunamadı.";
                string not = Kirp(g.Not, 200), ek = not == "" ? "" : " Not: " + not;
                switch (g.Islem)
                {
                    case "onay":
                        if (i.Durum != DOnay) return "İşlem onay beklemiyor.";
                        if (!Listede(d.Ayar.Onaycilar, kisi)) return "Onay yetkiniz yok (Finans Tanımları › Onaycılar).";
                        i.Onaylayan = kisi; i.OnayZamani = DateTime.Now; Gunluk(i, kisi, "Onaylandı." + ek); Calistir(d, i, kisi);
                        mesaj = $"SA-{i.Id:0000}: {i.Durum}." + (i.Hata != null ? " " + i.Hata : ""); break;
                    case "red":
                        if (i.Durum != DOnay) return "İşlem onay beklemiyor.";
                        if (!Listede(d.Ayar.Onaycilar, kisi)) return "Onay yetkiniz yok (Finans Tanımları › Onaycılar).";
                        i.Durum = DIptal; Gunluk(i, kisi, "Onay reddedildi; işlem iptal edildi." + ek); mesaj = $"SA-{i.Id:0000} reddedildi."; break;
                    case "simdi":
                        if (i.Durum != DBekliyor) return "İşlem faturalandırma beklemiyor.";
                        i.Tarih = DateTime.Today.ToString("yyyy-MM-dd", Inv); Gunluk(i, kisi, "Faturalandırma tarihi bugüne çekildi." + ek); Calistir(d, i, kisi);
                        mesaj = $"SA-{i.Id:0000}: {i.Durum}."; break;
                    case "iptal":
                        if (i.Durum == DIptal) return "İşlem zaten iptal edilmiş.";
                        int n = Tersle(i, "sa"); i.Durum = DIptal;
                        Gunluk(i, kisi, (n > 0 ? $"İptal edildi: satış / yansıtma faturası ve {i.Hedef} alış kaydı ters çevrildi ({n} fiş); {i.Kaynak} alış faturası kaydı yerinde." : "İptal edildi (belge oluşmamıştı).") + ek);
                        mesaj = $"SA-{i.Id:0000} iptal edildi."; break;
                    case "yeniden":
                        if (i.Durum == DHata) { Gunluk(i, kisi, "Yeniden denendi." + ek); Calistir(d, i, kisi); mesaj = $"SA-{i.Id:0000}: {i.Durum}." + (i.Hata != null ? " " + i.Hata : ""); break; }
                        if (i.Durum != DIptal) return "Yalnız hatalı ya da iptal edilmiş işlem yeniden oluşturulur.";
                        var f = d.Faturalar.FirstOrDefault(x => x.Id == i.FaturaId); if (f == null) return "Orijinal alış faturası silinmiş; fatura yeniden girilmeli.";
                        var siralar = i.Satirlar.Select(s => s.Sira).Where(s => s < f.Satirlar.Count && f.Satirlar[s].SaFatura).ToList();
                        if (siralar.Count != i.Satirlar.Count) return "Fatura kalemleri değişmiş; işlem faturadan yeniden açılmalı.";
                        if (d.Islemler.Any(x => Aktif(x) && x.FaturaId == f.Id && x.Satirlar.Any(s => siralar.Contains(s.Sira)))) return "Mükerrer: bu kalemler için açık bir işlem zaten var.";
                        // alış kaydı ters çevrilmediyse yeni işleme devredilir (ikinci kez kayıt oluşmasın)
                        var devir = i.Fisler.Where(x => x.Grup == "alis" && !x.Ters && !i.Fisler.Any(y => y.Ters && y.No == x.No + "-T")).ToList();
                        bool devret = devir.Count > 0;
                        d.Ayar ??= new SaAyar();
                        var yeni = new SaIslem { Id = d.Islemler.Max(x => x.Id) + 1, FaturaId = f.Id, FaturaNo = f.FaturaNo, FaturaTarihi = f.Tarih, Tedarikci = f.Tedarikci, Kaynak = i.Kaynak, Hedef = i.Hedef, Tur = i.Tur, Tarih = i.Tarih, ParaBirimi = i.ParaBirimi, Olusturan = kisi, Zaman = DateTime.Now,
                            Satirlar = i.Satirlar, MaliyetToplam = i.MaliyetToplam, Tutar = i.Tutar, KdvToplam = i.KdvToplam, GenelToplam = i.GenelToplam, Kar = i.Kar };
                        if (devret)
                        {
                            yeni.AlisKayitNo = i.AlisKayitNo; yeni.Fisler.AddRange(devir); foreach (var x in devir) i.Fisler.Remove(x);
                            var c = i.CariHareketler.Where(x => x.Grup == "alis").ToList(); yeni.CariHareketler.AddRange(c); foreach (var x in c) i.CariHareketler.Remove(x);
                            var s = i.StokHareketleri.Where(x => x.Grup == "alis").ToList(); yeni.StokHareketleri.AddRange(s); foreach (var x in s) i.StokHareketleri.Remove(x);
                            Gunluk(i, kisi, $"Alış faturası kaydı SA-{yeni.Id:0000} işlemine devredildi.");
                        }
                        d.Islemler.Add(yeni);
                        Gunluk(yeni, kisi, $"SA-{i.Id:0000} iptal edildikten sonra yeniden oluşturuldu." + ek);
                        if (d.Ayar.OnayGerekli) { yeni.Durum = DOnay; Gunluk(yeni, kisi, "Onay bekleniyor."); } else Calistir(d, yeni, kisi);
                        mesaj = $"SA-{yeni.Id:0000} açıldı: {yeni.Durum}."; break;
                    default: return "İşlem tanınmadı.";
                }
                Yaz(); return null;
            }
        }
    }
}
