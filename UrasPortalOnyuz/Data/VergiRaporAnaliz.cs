// ============================================================
// VERGİ VE SGK RAPORU — SİMÜLASYON · ÇEYREKLİK ANALİZ · YIL SONU PROJEKSİYONU (1 Ara 2026; "Geliştirme Talepleri" 3 – 5. başlıklar)
//   VergiRaporKayit'in beşinci parçası. KESİNLEŞMİŞ TAHAKKUKLARDAN AYRI tutulan iki veri kümesi:
//   · Mali veriler (şirket × yıl × çeyrek, KÜMÜLATİF): ticari kâr / zarar, kanunen kabul edilmeyen giderler, istisna ve indirimler, mahsup edilecek geçmiş yıl zararı,
//       (yıl sonu için) mahsup edilecek vergiler, kurumlar vergisi oranı. Geçici vergi ve yıl sonu kurumlar vergisi projeksiyonu bunlardan hesaplanır.
//       Portalda gerçek muhasebe (mizan) bağlantısı YOK → bu veriler elle girilir ya da örnek veridir; ekranda kaynağı yazar.
//   · Simülasyon düzeltmeleri (şirket × rapor ayı × yükümlülük): senaryo tutarı (±) ve notu. Kayıtlara (Kayitlar) hiç dokunmaz.
//   · Bordro özeti: Konsolide İK Paneli bordrosundan şirket bazında SGK / gelir vergisi / damga vergisi (kayıt açmadan; simülasyonun gerçek veri kaynağı).
// ============================================================
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;

namespace WebApplication3.Data
{
    public static partial class VergiRaporKayit
    {
        public class MaliVeri
        {
            public string Sirket { get; set; } public int Yil { get; set; } public int Ceyrek { get; set; }   // 1 – 4; değerler yılbaşından çeyrek sonuna KÜMÜLATİF
            public decimal? TicariKar { get; set; } public decimal? Kkeg { get; set; } public decimal? Istisna { get; set; } public decimal? GecmisZarar { get; set; }
            public decimal? Mahsup { get; set; }   // mahsup edilecek vergiler (yıl içinde kesinti yoluyla ödenenler; yıl sonu hesabında düşülür)
            public decimal? Oran { get; set; }     // kurumlar vergisi oranı % (boşsa genel oran)
            public bool Ornek { get; set; } public string Giren { get; set; } public DateTime Zaman { get; set; }
        }
        public class MaliIstek { public List<MaliVeri> Satirlar { get; set; } }
        /// <summary>Şirket × yıl × çeyrek mali verisini yazar (var olanı günceller); bütün alanları boş gelen satır silinir. Değişiklik günlüğe yazılır.</summary>
        public static string MaliKaydet(MaliIstek g, string kisi)
        {
            var l = (g?.Satirlar ?? new List<MaliVeri>()).Where(x => x != null).ToList(); if (l.Count == 0) return "Mali veri okunamadı.";
            foreach (var x in l)
            {
                if (!Sirketler.Contains(x.Sirket ?? "")) return "Şirket seçilmeli."; if (x.Yil < 2000 || x.Yil > 2100 || x.Ceyrek < 1 || x.Ceyrek > 4) return "Yıl / çeyrek geçersiz.";
                foreach (var v in new[] { x.Kkeg, x.Istisna, x.GecmisZarar, x.Mahsup }) if (v.HasValue && (v < 0 || v > 1_000_000_000_000m)) return "Kanunen kabul edilmeyen gider, istisna, geçmiş yıl zararı ve mahsup tutarları 0 ya da daha büyük olmalı.";
                if (x.TicariKar.HasValue && Math.Abs(x.TicariKar.Value) > 1_000_000_000_000m) return "Ticari kâr / zarar çok büyük."; if (x.Oran.HasValue && (x.Oran < 0 || x.Oran > 60)) return "Kurumlar vergisi oranı % 0 ile % 60 arasında olmalı.";
            }
            lock (Kilit)
            {
                var d = Yukle(); var fark = new List<string>();
                foreach (var x in l)
                {
                    var m = d.MaliVeriler.FirstOrDefault(y => y.Sirket == x.Sirket && y.Yil == x.Yil && y.Ceyrek == x.Ceyrek);
                    bool bos = !x.TicariKar.HasValue && !x.Kkeg.HasValue && !x.Istisna.HasValue && !x.GecmisZarar.HasValue && !x.Mahsup.HasValue && !x.Oran.HasValue;
                    string eski = m == null ? "—" : $"kâr {Para(m.TicariKar)} · KKEG {Para(m.Kkeg)} · istisna {Para(m.Istisna)} · zarar {Para(m.GecmisZarar)} · mahsup {Para(m.Mahsup)} · oran {(m.Oran.HasValue ? "% " + m.Oran.Value.ToString("0.##", Tr) : "—")}";
                    if (bos) { if (m != null) { d.MaliVeriler.Remove(m); fark.Add($"{x.Sirket} {x.Yil} / {x.Ceyrek}. Çeyrek: silindi ({eski})"); } continue; }
                    if (m == null) { m = new MaliVeri { Sirket = x.Sirket, Yil = x.Yil, Ceyrek = x.Ceyrek }; d.MaliVeriler.Add(m); }
                    m.TicariKar = x.TicariKar; m.Kkeg = x.Kkeg; m.Istisna = x.Istisna; m.GecmisZarar = x.GecmisZarar; m.Mahsup = x.Mahsup; m.Oran = x.Oran; m.Ornek = false; m.Giren = kisi; m.Zaman = DateTime.Now;
                    string yeni = $"kâr {Para(m.TicariKar)} · KKEG {Para(m.Kkeg)} · istisna {Para(m.Istisna)} · zarar {Para(m.GecmisZarar)} · mahsup {Para(m.Mahsup)} · oran {(m.Oran.HasValue ? "% " + m.Oran.Value.ToString("0.##", Tr) : "—")}";
                    if (eski != yeni) fark.Add($"{x.Sirket} {x.Yil} / {x.Ceyrek}. Çeyrek (kümülatif): {eski} → {yeni}");
                }
                if (fark.Count > 0) { Gunluk(d, kisi, "Mali Veri Girişi", null, string.Join(" ; ", fark.Take(8)) + (fark.Count > 8 ? " …" : "")); Yaz(); }
            }
            return null;
        }

        public class SimDuzeltme { public string Sirket { get; set; } public int Yil { get; set; } public int Ay { get; set; } public string Yukumluluk { get; set; } public decimal Tutar { get; set; } public string Not { get; set; } public string Giren { get; set; } public DateTime Zaman { get; set; } }
        public class SimIstek { public int Yil { get; set; } public int Ay { get; set; } public List<SimDuzeltme> Satirlar { get; set; } }
        /// <summary>Bir rapor ayının senaryo düzeltmelerini yazar (o ayın önceki düzeltmelerinin yerine geçer). Kesinleşmiş tahakkuklara dokunmaz.</summary>
        public static string SimKaydet(SimIstek g, string kisi)
        {
            if (g == null || g.Yil < 2000 || g.Yil > 2100 || g.Ay < 1 || g.Ay > 12) return "Rapor yılı / ayı geçersiz.";
            var yeni = (g.Satirlar ?? new List<SimDuzeltme>()).Where(x => x != null && Sirketler.Contains(x.Sirket ?? "") && !string.IsNullOrWhiteSpace(x.Yukumluluk) && (x.Tutar != 0 || !string.IsNullOrWhiteSpace(x.Not)))
                .Select(x => new SimDuzeltme { Sirket = x.Sirket, Yil = g.Yil, Ay = g.Ay, Yukumluluk = Kirp(x.Yukumluluk, 80), Tutar = Math.Round(x.Tutar, 2), Not = Kirp(x.Not, 200), Giren = kisi, Zaman = DateTime.Now }).ToList();
            if (yeni.Any(x => Math.Abs(x.Tutar) > 1_000_000_000_000m)) return "Senaryo tutarı çok büyük.";
            lock (Kilit)
            {
                var d = Yukle(); int eski = d.Simulasyonlar.RemoveAll(x => x.Yil == g.Yil && x.Ay == g.Ay); d.Simulasyonlar.AddRange(yeni);
                Gunluk(d, kisi, "Simülasyon Senaryosu", null, $"{AyAdlari[g.Ay - 1]} {g.Yil}: {yeni.Count} senaryo düzeltmesi (önceki {eski}) · net etki {Para(yeni.Sum(x => x.Tutar))}" + (yeni.Count > 0 ? " · " + string.Join(" ; ", yeni.Take(6).Select(x => $"{x.Sirket} {x.Yukumluluk} {Para(x.Tutar)}")) : "")); Yaz();
            }
            return null;
        }

        /// <summary>Konsolide İK Paneli bordrosunun şirket bazında özeti (bütün dönemler): SGK (işçi + işveren − teşvik), gelir vergisi, damga vergisi. Kayıt açmaz; simülasyonun gerçek veri kaynağıdır.</summary>
        public static object BordroOzet()
        {
            var s = new List<object>();
            try
            {
                foreach (string donem in BordroDonemleri())
                {
                    var liste = PersonelMaliyetOrnek.ListeDonem(donem); if (liste == null) continue;
                    foreach (var gr in liste.Select(p => new { p, h = p.Hesap }).Where(x => x.h.SgkMatrahi > 0).GroupBy(x => SirketEsle(x.p.SgkIsvereni)).Where(x => x.Key != null))
                        s.Add(new { donem, sirket = gr.Key, kisi = gr.Count(), sgk = Math.Round(Math.Max(0m, gr.Sum(y => y.h.SgkIsciToplam) + gr.Sum(y => y.h.SgkIsverenToplam) - gr.Sum(y => y.h.TesvikIndirimi)), 2), tesvik = Math.Round(gr.Sum(y => y.h.TesvikIndirimi), 2), gv = Math.Round(gr.Sum(y => y.h.GvTutari), 2), dv = Math.Round(gr.Sum(y => y.h.DvTutari), 2) });
                }
            }
            catch (Exception ex) { return new { hata = ex.Message, satirlar = s }; }
            return new { hata = (string)null, satirlar = s };
        }

        public static object PaketAnaliz() { lock (Kilit) { var d = Yukle(); return new { maliVeriler = d.MaliVeriler.ToList(), simulasyonlar = d.Simulasyonlar.ToList() }; } }

        // ---------- örnek mali veriler (OrnekEk / OrnekEkSil içinden; kilit alınmış halde) ----------
        static void OrnekMaliSil(Depo_ d) { d.MaliVeriler.RemoveAll(x => x.Ornek); }
        static void OrnekMali(Depo_ d, Random rnd, int yil)
        {
            // gerçek mali verisi girilmiş şirket × çeyrek üzerine yazılmaz; rakamlar örnektir (Ornek = true)
            foreach (string s in Sirketler.Take(10))
            {
                decimal ceyrekKar = Math.Round((decimal)(rnd.NextDouble() * 9_000_000 + 1_500_000) * (rnd.Next(6) == 0 ? -0.4m : 1m), 0), kum = 0m, kkeg = 0m, ist = 0m; decimal zarar = rnd.Next(4) == 0 ? Math.Round((decimal)(rnd.NextDouble() * 4_000_000 + 500_000), 0) : 0m;
                for (int c = 1; c <= 3; c++)
                {
                    kum += Math.Round(ceyrekKar * (decimal)(0.8 + rnd.NextDouble() * 0.5), 0); kkeg += Math.Round((decimal)(rnd.NextDouble() * 320_000 + 60_000), 0); ist += Math.Round((decimal)(rnd.NextDouble() * 450_000), 0);
                    if (d.MaliVeriler.Any(x => x.Sirket == s && x.Yil == yil && x.Ceyrek == c && !x.Ornek)) continue;
                    d.MaliVeriler.Add(new MaliVeri { Sirket = s, Yil = yil, Ceyrek = c, TicariKar = kum, Kkeg = kkeg, Istisna = ist, GecmisZarar = zarar, Mahsup = c == 3 ? Math.Round((decimal)(rnd.NextDouble() * 180_000), 0) : (decimal?)null, Ornek = true, Giren = OrnekKisiler[rnd.Next(OrnekKisiler.Length)], Zaman = DateTime.Now });
                }
            }
        }
    }
}
