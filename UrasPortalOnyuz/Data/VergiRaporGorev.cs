// ============================================================
// VERGİ VE SGK RAPORU — GÖREVLER VE BANKA EŞLEŞTİRME (1 Ara 2026; değerlendirme sonrası kullanıcı: "hepsini sıra ile yap")
//   VergiRaporKayit'in dördüncü parçası:
//   · Görevler: bir vergi satırı (ya da genel konu) için kişiye görev atanır; Açık → Tamamlandı / İptal. Kalıcıdır (App_Data/vergi-rapor.json).
//       Atanan portal kullanıcısıysa mesaj kutusuna (Mesaj ekranı) bildirim düşer — portalda gerçek e-posta gönderimi YOK (Uretilen/Services/EmailService boş kalıptır);
//       e-posta, ekrandaki düğmeyle kullanıcının kendi posta uygulamasında hazır konu / metinle açılır (IbkbOrnek görevleriyle aynı yol).
//       "Vade Görevlerini Üret": sorumlusu tanımlı yükümlülüklerde vadesi geçmiş ya da 7 gün içinde gelen açık GERÇEK kayıtlar için sorumluya görev açar (kayıt başına bir açık görev).
//   · Banka eşleştirme: Konsolide Finansal Takip Paneli'ndeki banka hareketlerinden (FinekraOrnek; portalda ÖRNEK üretilen veri) "Vergi / SGK" çıkışları açık borçlarla eşleştirilir.
//       Öneri puanı: tutar birebir / yakın + açıklamadaki yükümlülük ve dönem + vade yakınlığı. Hiçbir eşleşme kendiliğinden yazılmaz; kullanıcı onaylayınca ödeme olarak işlenir.
// ============================================================
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;

namespace WebApplication3.Data
{
    public static partial class VergiRaporKayit
    {
        public class GorevOlay { public DateTime Zaman { get; set; } public string Kisi { get; set; } public string Islem { get; set; } public string Not { get; set; } }
        public class Gorev
        {
            public int Id { get; set; }
            public int KayitId { get; set; }            // bağlı vergi kaydı (0 = kayda bağlı değil)
            public string Sirket { get; set; }
            public string Yukumluluk { get; set; }
            public string Donem { get; set; }
            public string Konu { get; set; }
            public string Aciklama { get; set; }
            public string Atanan { get; set; }
            public string Atayan { get; set; }
            public string Termin { get; set; }          // yyyy-MM-dd
            public string Durum { get; set; }           // Açık · Tamamlandı · İptal
            public DateTime Zaman { get; set; }
            public DateTime? Kapanis { get; set; }
            public string Kapatan { get; set; }
            public bool Otomatik { get; set; }          // vade uyarısından üretildi
            public string Bildirim { get; set; }
            public List<GorevOlay> Gecmis { get; set; } = new List<GorevOlay>();
        }
        public class GorevIstek { public int Id { get; set; } public string Islem { get; set; } public int KayitId { get; set; } public string Sirket { get; set; } public string Yukumluluk { get; set; } public string Donem { get; set; } public string Konu { get; set; } public string Aciklama { get; set; } public string Atanan { get; set; } public string Termin { get; set; } public string Not { get; set; } }

        static string KullaniciKodu(string ad) { var k = OrnekVeri.Kullanicilar.FirstOrDefault(x => x.Ad == ad); return k.Kod; }
        /// <summary>Atanan portal kullanıcısıysa mesaj kutusuna bildirim yazar (Mesaj ekranı; bellek içidir, yeniden başlatınca silinir — görevin kendisi kalıcıdır).</summary>
        static string GorevBildir(Gorev g, string gonderenAd, string baslik)
        {
            string kod = KullaniciKodu(g.Atanan); if (string.IsNullOrEmpty(kod)) return "";
            try
            {
                string gonderen = KullaniciKodu(gonderenAd); if (string.IsNullOrEmpty(gonderen)) gonderen = "it02";
                lock (OrnekVeri.Mesajlar) OrnekVeri.Mesajlar.Add(new OrnekVeri.Mesaj { Id = OrnekVeri.SonMesajId() + 1, Gonderen = gonderen, Alici = kod, Tarih = DateTime.Now, Metin = $"[{baslik}] {g.Konu}\n{(string.IsNullOrEmpty(g.Sirket) ? "" : g.Sirket + " · ")}{g.Yukumluluk}{(string.IsNullOrEmpty(g.Donem) ? "" : " · " + g.Donem)}\n{g.Aciklama}\nTermin: {TarihYaz(g.Termin)}\nGörev (Vergi ve SGK Raporu): /VergiRaporu?sekme=kontrol" });
                return "Portal mesajı → " + g.Atanan;
            }
            catch (Exception ex) { Console.WriteLine("[Vergi Raporu] görev mesajı yazılamadı: " + ex.Message); return ""; }
        }
        /// <summary>islem: ata (yeni ya da açık görevi güncelle) · tamamla · iptal · yenidenAc. Tamamlamayı atanan kişi ya da giriş yetkisi olan herkes yapabilir.</summary>
        public static string GorevKaydet(GorevIstek g, string kisi)
        {
            if (g == null) return "Görev okunamadı.";
            lock (Kilit)
            {
                var d = Yukle(); var m = g.Id > 0 ? d.Gorevler.FirstOrDefault(x => x.Id == g.Id) : null; if (g.Id > 0 && m == null) return "Görev bulunamadı.";
                switch (g.Islem)
                {
                    case "ata":
                    {
                        string konu = Kirp(g.Konu, 160), atanan = Kirp(g.Atanan, 80); if (konu == "") return "Görev konusu girilmeli."; if (atanan == "") return "Görevin atanacağı kişi seçilmeli.";
                        if (!TarihMi(g.Termin, out var termin)) return "Termin tarihi geçersiz.";
                        if (m != null && m.Durum != "Açık") return "Yalnız açık görev güncellenebilir.";
                        bool yeni = m == null;
                        if (yeni)
                        {
                            var k = g.KayitId > 0 ? d.Kayitlar.FirstOrDefault(x => x.Id == g.KayitId) : null;
                            m = new Gorev { Id = d.Gorevler.Count == 0 ? 1 : d.Gorevler.Max(x => x.Id) + 1, KayitId = k?.Id ?? 0, Sirket = k?.Sirket ?? Kirp(g.Sirket, 60), Yukumluluk = k?.Yukumluluk ?? Kirp(g.Yukumluluk, 80), Donem = k?.Donem ?? Kirp(g.Donem, 60), Atayan = kisi, Zaman = DateTime.Now, Durum = "Açık" };
                            d.Gorevler.Add(m);
                        }
                        string eskiAtanan = m.Atanan; m.Konu = konu; m.Aciklama = Kirp(g.Aciklama, 600); m.Atanan = atanan; m.Termin = termin;
                        m.Gecmis.Add(new GorevOlay { Zaman = DateTime.Now, Kisi = kisi, Islem = yeni ? "Atandı" : "Güncellendi", Not = $"{atanan} · termin {TarihYaz(termin)}" });
                        if (yeni || eskiAtanan != atanan) m.Bildirim = GorevBildir(m, kisi, yeni ? "Yeni Görev" : "Görev Size Devredildi");
                        Gunluk(d, kisi, yeni ? "Görev Atama" : "Görev Güncelleme", null, $"{m.Konu} → {m.Atanan} · termin {TarihYaz(m.Termin)}"); var ol = d.Gunluk[d.Gunluk.Count - 1]; ol.Sirket = m.Sirket ?? ""; ol.Yukumluluk = m.Yukumluluk ?? ""; ol.Donem = m.Donem ?? ""; ol.KayitId = m.KayitId;
                        break;
                    }
                    case "tamamla":
                        if (m == null) return "Görev bulunamadı."; if (m.Durum != "Açık") return "Görev açık değil.";
                        m.Durum = "Tamamlandı"; m.Kapanis = DateTime.Now; m.Kapatan = kisi; m.Gecmis.Add(new GorevOlay { Zaman = DateTime.Now, Kisi = kisi, Islem = "Tamamlandı", Not = Kirp(g.Not, 300) });
                        Gunluk(d, kisi, "Görev Tamamlama", null, $"{m.Konu} (atanan {m.Atanan})" + (string.IsNullOrWhiteSpace(g.Not) ? "" : " · " + Kirp(g.Not, 300))); { var ol = d.Gunluk[d.Gunluk.Count - 1]; ol.Sirket = m.Sirket ?? ""; ol.Yukumluluk = m.Yukumluluk ?? ""; ol.Donem = m.Donem ?? ""; ol.KayitId = m.KayitId; }
                        break;
                    case "iptal":
                        if (m == null) return "Görev bulunamadı."; if (m.Durum != "Açık") return "Görev açık değil.";
                        m.Durum = "İptal"; m.Kapanis = DateTime.Now; m.Kapatan = kisi; m.Gecmis.Add(new GorevOlay { Zaman = DateTime.Now, Kisi = kisi, Islem = "İptal", Not = Kirp(g.Not, 300) });
                        Gunluk(d, kisi, "Görev İptali", null, $"{m.Konu} (atanan {m.Atanan})"); { var ol = d.Gunluk[d.Gunluk.Count - 1]; ol.Sirket = m.Sirket ?? ""; ol.Yukumluluk = m.Yukumluluk ?? ""; ol.Donem = m.Donem ?? ""; ol.KayitId = m.KayitId; }
                        break;
                    case "yenidenAc":
                        if (m == null) return "Görev bulunamadı."; if (m.Durum == "Açık") return "Görev zaten açık.";
                        m.Durum = "Açık"; m.Kapanis = null; m.Kapatan = null; m.Gecmis.Add(new GorevOlay { Zaman = DateTime.Now, Kisi = kisi, Islem = "Yeniden Açıldı", Not = Kirp(g.Not, 300) });
                        Gunluk(d, kisi, "Görevi Yeniden Açma", null, $"{m.Konu} (atanan {m.Atanan})"); { var ol = d.Gunluk[d.Gunluk.Count - 1]; ol.Sirket = m.Sirket ?? ""; ol.Yukumluluk = m.Yukumluluk ?? ""; ol.Donem = m.Donem ?? ""; ol.KayitId = m.KayitId; }
                        break;
                    default: return "İşlem tanınmadı.";
                }
                Yaz();
            }
            return null;
        }
        /// <summary>Sorumlusu tanımlı yükümlülüklerde vadesi geçmiş / 7 gün içinde gelen açık GERÇEK kayıtlar için sorumluya görev açar (kayıt başına tek açık görev). Dönen: açılan görev sayısı.</summary>
        public static string GorevUret(string kisi, out string mesaj)
        {
            mesaj = null; int n = 0, sorumsuz = 0;
            lock (Kilit)
            {
                var d = Yukle(); var bugun = DateTime.Today; int sira = d.Gorevler.Count == 0 ? 0 : d.Gorevler.Max(x => x.Id);
                foreach (var k in d.Kayitlar.Where(k => !k.Ornek && (k.Tip == "cari" || k.Tip == "yap") && KalanOf(k) > 0).ToList())
                {
                    string v = TakvimVade(d, k); if (v == "" || !DateTime.TryParseExact(v, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var vade) || (vade - bugun).Days > 7) continue;
                    if (d.Gorevler.Any(x => x.KayitId == k.Id && x.Durum == "Açık")) continue;
                    string anahtar = k.Tip == "yap" ? null : k.Yukumluluk; var s = anahtar == null ? null : d.Sorumlular.FirstOrDefault(x => x.Yukumluluk == anahtar);
                    if (s == null) { sorumsuz++; continue; }
                    var g = new Gorev { Id = ++sira, KayitId = k.Id, Sirket = k.Sirket, Yukumluluk = k.Yukumluluk, Donem = k.Donem, Konu = (vade < bugun ? "Vadesi Geçti: " : "Vadesi Yaklaşıyor: ") + $"{k.Sirket} · {k.Yukumluluk} · {k.Donem}", Aciklama = $"Kalan borç {Para(KalanOf(k))} · vade {vade:dd.MM.yyyy}. Ödeme yapıldıysa ödeme ve dekont girilmeli; yapılmadıysa Nakit Akış Planlama'ya alınmalı.", Atanan = s.Kisi, Atayan = kisi, Termin = (vade < bugun ? bugun : vade).ToString("yyyy-MM-dd"), Durum = "Açık", Zaman = DateTime.Now, Otomatik = true };
                    g.Gecmis.Add(new GorevOlay { Zaman = DateTime.Now, Kisi = kisi, Islem = "Atandı", Not = "Vade uyarısından üretildi" }); g.Bildirim = GorevBildir(g, kisi, "Yeni Görev"); d.Gorevler.Add(g); n++;
                }
                if (n > 0) { Gunluk(d, kisi, "Vade Görevleri Üretme", null, $"{n} görev açıldı (vadesi geçmiş / 7 gün içinde gelen açık kayıtlar)."); Yaz(); }
            }
            mesaj = n > 0 ? $"{n} görev açıldı; atananlara portal mesajı gönderildi." + (sorumsuz > 0 ? $" Sorumlusu tanımlı olmayan {sorumsuz} kayıt için görev açılmadı (Ayarlar › Sorumlular)." : "") : (sorumsuz > 0 ? $"Görev açılmadı: {sorumsuz} açık kaydın yükümlülüğünde sorumlu tanımlı değil (Ayarlar › Sorumlular)." : "Görev gerektiren açık kayıt yok.");
            return null;
        }
        public static List<Gorev> Gorevler() { lock (Kilit) return Yukle().Gorevler.OrderByDescending(x => x.Id).ToList(); }
        /// <summary>Kişinin açık görevleri (ana sayfa zili).</summary>
        public static (int Adet, string EnYakinTermin) AcikGorevOzet(string kisi)
        {
            lock (Kilit) { var l = Yukle().Gorevler.Where(x => x.Durum == "Açık" && x.Atanan == kisi).ToList(); return (l.Count, l.Where(x => !string.IsNullOrEmpty(x.Termin)).Select(x => x.Termin).DefaultIfEmpty("").Min()); }
        }

        // ---------- BANKA EŞLEŞTİRME ----------
        static readonly (string Anahtar, string Yuk)[] BankaIpuclari =
        {
            ("KDV2", "KDV 2"), ("KDV 2", "KDV 2"), ("TEVKIFAT", "KDV 2"), ("KDV", "KDV 1"), ("MUHTASAR", "Muhtasar (Stopaj)"), ("STOPAJ", "Muhtasar (Stopaj)"), ("MUHSGK", "Muhtasar (Stopaj)"), ("SGK", "SGK (İşsizlik Dahil)"), ("PRIM", "SGK (İşsizlik Dahil)"),
            ("DAMGA", "Damga Vergisi"), ("GECICI", "Geçici Kurumlar Vergisi"), ("KURUMLAR", "Kurumlar Vergisi"), ("MTV", "Motorlu Taşıtlar Vergisi"), ("MOTORLU", "Motorlu Taşıtlar Vergisi"), ("EMLAK", "Emlak Vergisi"), ("YAPILANDIRMA", "yap"), ("TECIL", "yap"), ("TAKSIT", "yap")
        };
        static string Duz(string s) => (s ?? "").ToUpperInvariant().Replace('İ', 'I').Replace('Ş', 'S').Replace('Ğ', 'G').Replace('Ü', 'U').Replace('Ö', 'O').Replace('Ç', 'C').Replace('ı', 'I');
        /// <summary>Açıklamadaki dönem ("2026/09", "09/2026", "EYLÜL 2026") → kaydın vergi dönemi metniyle karşılaştırmak için (yıl, ay); bulunamazsa (0, 0).</summary>
        static (int Yil, int Ay) AciklamaDonem(string duz)
        {
            var m = System.Text.RegularExpressions.Regex.Match(duz, @"(20\d\d)\s*[/\-\.]\s*(0?[1-9]|1[0-2])\b"); if (m.Success) return (int.Parse(m.Groups[1].Value), int.Parse(m.Groups[2].Value));
            m = System.Text.RegularExpressions.Regex.Match(duz, @"\b(0?[1-9]|1[0-2])\s*[/\-\.]\s*(20\d\d)"); if (m.Success) return (int.Parse(m.Groups[2].Value), int.Parse(m.Groups[1].Value));
            for (int i = 0; i < 12; i++) { m = System.Text.RegularExpressions.Regex.Match(duz, Duz(AyAdlari[i]) + @"\s+(20\d\d)"); if (m.Success) return (int.Parse(m.Groups[1].Value), i + 1); }
            return (0, 0);
        }
        /// <summary>Banka hareketlerindeki "Vergi / SGK" çıkışları ve her biri için en uygun açık kayıt önerileri (en çok 3). Rapora ödeme olarak işlenmiş hareketler listede yer almaz.</summary>
        public static object BankaAdaylari(int gun = 120)
        {
            List<BankaHareketi> hareketler;
            try { hareketler = FinekraOrnek.Listele(null, DateTime.Today.AddDays(-Math.Max(7, Math.Min(400, gun))), DateTime.Today).Where(h => h.Yon == "Çıkış" && h.IslemTuru == "Vergi / SGK").ToList(); }
            catch (Exception ex) { return new { hata = "Banka hareketleri okunamadı: " + ex.Message, satirlar = new object[0], kaynak = "" }; }
            lock (Kilit)
            {
                var d = Yukle(); var islenen = new HashSet<string>(d.Kayitlar.SelectMany(k => k.Odemeler).Select(o => o.BelgeNo ?? "").Where(x => x.StartsWith("FNK-")));
                var nakitDoc = new HashSet<int>(d.Kayitlar.SelectMany(k => k.Odemeler).Where(o => o.NakitDoc > 0).Select(o => o.NakitDoc));
                var acik = d.Kayitlar.Where(k => KalanOf(k) > 0).Select(k => new { k, kalan = Math.Round(KalanOf(k), 2), vade = TakvimVade(d, k) }).ToList();
                var satirlar = hareketler.Where(h => !islenen.Contains(h.No ?? "") && !(h.NakitAkisDocEntry > 0 && nakitDoc.Contains(h.NakitAkisDocEntry ?? 0))).OrderByDescending(h => h.Tarih).Take(200).Select(h =>
                {
                    string duz = Duz(h.Aciklama + " " + h.KarsiAd); var ipucu = BankaIpuclari.Where(x => duz.Contains(x.Anahtar)).Select(x => x.Yuk).Distinct().ToList(); var (dy, da) = AciklamaDonem(duz);
                    string donemAd = dy > 0 ? $"{AyAdlari[da - 1]} {dy}" : null; bool sgk = duz.Contains("SGK") || duz.Contains("SOSYAL GUVENLIK");
                    var adaylar = acik.Where(x => x.k.Sirket == h.Sirket || x.k.NakitSirket == h.Sirket).Select(x =>
                    {
                        int puan = 0; var neden = new List<string>(); decimal fark = Math.Abs(x.kalan - h.Tutar);
                        if (fark < 0.01m) { puan += 100; neden.Add("Tutar Birebir"); } else if (h.Tutar > 0 && fark / h.Tutar <= 0.01m) { puan += 60; neden.Add("Tutar Yakın"); }
                        bool yukUyar = x.k.Tip == "yap" ? ipucu.Contains("yap") : ipucu.Contains(x.k.Yukumluluk); if (yukUyar) { puan += 20; neden.Add("Açıklamada Yükümlülük"); }
                        if (donemAd != null && string.Equals(x.k.Donem, donemAd, StringComparison.OrdinalIgnoreCase)) { puan += 20; neden.Add("Açıklamada Dönem"); }
                        if ((x.k.Kurum == "SGK") == sgk && (sgk || duz.Contains("GIB") || duz.Contains("VERGI") || duz.Contains(" VD"))) { puan += 5; }
                        if (x.vade != "" && DateTime.TryParseExact(x.vade, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var v) && Math.Abs((v - h.Tarih.Date).Days) <= 10) { puan += 10; neden.Add("Vade Yakın"); }
                        return new { x.k, x.kalan, x.vade, puan, neden };
                    }).Where(x => x.puan >= 40).OrderByDescending(x => x.puan).ThenBy(x => Math.Abs(x.kalan - h.Tutar)).Take(3)
                      .Select(x => new { kayitId = x.k.Id, sirket = x.k.Sirket, yuk = x.k.Yukumluluk, donem = x.k.Donem, kalan = x.kalan, vade = x.vade, puan = x.puan, neden = string.Join(" · ", x.neden), ornek = x.k.Ornek, tip = x.k.Tip,
                          tutarUyar = Math.Abs(x.kalan - h.Tutar) < 0.01m || (h.Tutar > 0 && Math.Abs(x.kalan - h.Tutar) / h.Tutar <= 0.01m), yazilacak = Math.Min(x.kalan, Math.Round(h.Tutar, 2)) }).ToList();
                    return new { id = h.Id, no = h.No, tarih = h.Tarih.ToString("yyyy-MM-dd"), sirket = h.Sirket, banka = h.Banka, hesap = h.HesapKodu, tutar = h.Tutar, karsi = h.KarsiAd, aciklama = h.Aciklama, durum = h.Durum, adaylar };
                }).ToList();
                return new { hata = (string)null, satirlar, kaynak = "Konsolide Finansal Takip Paneli · Banka Hareketleri (Portalda Örnek Üretilen Veri)" };
            }
        }
        public class BankaEsleIstek { public int HareketId { get; set; } public int KayitId { get; set; } }
        /// <summary>Banka hareketini seçilen kayda ödeme olarak işler: tutar = hareket tutarı ile kalan borcun küçüğü; belge no = hareket no (aynı hareket ikinci kez işlenmez).</summary>
        public static string BankaEsle(BankaEsleIstek g, string kisi, out string mesaj)
        {
            mesaj = null; BankaHareketi h; try { h = FinekraOrnek.Bul(g?.HareketId ?? 0); } catch { h = null; }
            if (h == null) return "Banka hareketi bulunamadı."; if (h.Yon != "Çıkış") return "Yalnız çıkış hareketi ödeme olarak işlenir.";
            lock (Kilit)
            {
                var d = Yukle(); var k = d.Kayitlar.FirstOrDefault(x => x.Id == g.KayitId); if (k == null) return "Kayıt bulunamadı.";
                if (d.Kayitlar.SelectMany(x => x.Odemeler).Any(o => o.BelgeNo == h.No)) return "Bu banka hareketi daha önce ödeme olarak işlenmiş.";
                decimal kalan = Math.Round(KalanOf(k), 2); if (kalan <= 0) return "Kayıtta kalan borç yok."; decimal tutar = Math.Min(kalan, Math.Round(h.Tutar, 2)); if (tutar <= 0) return "Hareket tutarı geçersiz.";
                bool baska = h.Sirket != k.Sirket;
                var od = new Odeme { Id = d.Kayitlar.SelectMany(x => x.Odemeler).Select(x => x.Id).DefaultIfEmpty(0).Max() + 1, Tarih = h.Tarih.ToString("yyyy-MM-dd"), Tutar = tutar, Tur = baska ? "Başka Şirket" : "Nakit", Kanal = Kirp($"{h.Banka} · {h.HesapKodu}", 80), BelgeNo = Kirp(h.No, 60), KarsiKod = baska ? Kirp(h.Sirket, 40) : "", Aciklama = Kirp("Banka hareketi: " + h.Aciklama, 300), Giren = kisi, Zaman = DateTime.Now };
                k.Odemeler.Add(od);
                Gunluk(d, kisi, "Ödeme Kaydı (Banka Eşleştirme)", k, $"{TarihYaz(od.Tarih)} · {Para(od.Tutar)} · {od.Kanal} · hareket {h.No}" + (Math.Round(h.Tutar, 2) != tutar ? $" (hareket tutarı {Para(h.Tutar)})" : "")); Yaz();
                mesaj = $"{h.No} hareketi {k.Sirket} · {k.Yukumluluk} · {k.Donem} kaydına {Para(tutar)} ödeme olarak işlendi.";
            }
            return null;
        }
    }
}
