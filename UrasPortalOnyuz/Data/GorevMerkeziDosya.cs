// ============================================================
// PERSONEL GÖREV DOSYASI — 9 Ara 2026 (/PersonelGorevDosya, İnsan Kaynakları › Personel ve Organizasyon)
// Kullanıcı "Ozge_Isen_Pazarlama_Gorev_Matrisi.xlsx" dosyasını verdi: "İK'ya bir rapor ekle, burada yazan tüm detaylar olsun; sıra ile tüm kişiler için dosya ekleyeceğiz."
// Kişi başına BİR Excel çalışma kitabı yüklenir; kitabın BÜTÜN sayfaları (Özet · Görev Matrisi · Veri Kaynakları · Periyodik Raporlar · Performans · Araştırma Konuları …)
// hücre hücre saklanır ve ekranda sayfa = sekme olarak gösterilir. Sayfa adları ve düzeni dosyadan gelir (kişiden kişiye değişebilir) — KODA İÇERİK GÖMÜLMEZ.
// Kayıt: App_Data/personel-gorev-dosya/dizin.json (kimin dosyası, yükleyen, zaman, sürüm) + N.json (sayfalar) + N.xlsx (yüklenen özgün dosya; indirilebilir).
// Yetki: yönetici herkesi görür ve yükler; diğer kullanıcılar yalnız kendi dosyasını görür. Kişiler: Görev Merkezi kişi listesi (Konsolide İK Paneli).
// Görev Merkezi › Görev Tanımları Ve Sorumlulukları'ndan BAĞIMSIZDIR: buraya yüklenen dosya oradaki departman matrisini değiştirmez.
// GorevMerkezi sınıfının dördüncü parçası (kişi listesi, yetki ve ad eşleme yardımcıları ortak).
// ============================================================
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;

namespace WebApplication3.Data
{
    public class GdSayfa { public string Ad { get; set; } public List<List<string>> Satirlar { get; set; } = new List<List<string>>(); }
    public class GdKayit
    {
        public int Id { get; set; } public string Kisi { get; set; } public string DosyaAdi { get; set; } public string Yukleyen { get; set; } public DateTime Zaman { get; set; } public int Surum { get; set; }
        public int SayfaSayisi { get; set; } public int GorevSayisi { get; set; } public List<string> SayfaAdlari { get; set; } = new List<string>();
        // 10 Ara 2026 (Detay penceresi): ilk yükleme (bu tarihten önce Surum > 1 olan kayıtlarda bilinmiyor → null) ve sürüm geçmişi
        public DateTime? IlkZaman { get; set; } public string IlkYukleyen { get; set; } public List<GdSurum> Gecmis { get; set; } = new List<GdSurum>();
    }
    public class GdSurum { public int Surum { get; set; } public string DosyaAdi { get; set; } public string Yukleyen { get; set; } public DateTime Zaman { get; set; } public int SayfaSayisi { get; set; } public int GorevSayisi { get; set; } }

    public static partial class GorevMerkezi
    {
        static readonly object GdKilit = new object();
        static List<GdKayit> _gd; static readonly Dictionary<int, List<GdSayfa>> _gdSayfa = new Dictionary<int, List<GdSayfa>>();
        static string GdDizin => string.IsNullOrEmpty(PersonelMaliyetKalici.Dizin) ? null : Path.Combine(PersonelMaliyetKalici.Dizin, "App_Data", "personel-gorev-dosya");
        static List<GdKayit> GdYukle()
        {
            if (_gd != null) return _gd; _gd = new List<GdKayit>();
            try { string f = GdDizin == null ? null : Path.Combine(GdDizin, "dizin.json"); if (f != null && File.Exists(f)) _gd = JsonSerializer.Deserialize<List<GdKayit>>(File.ReadAllText(f), Secenek) ?? new List<GdKayit>(); }
            catch (Exception ex) { Console.WriteLine("[Personel Görev Dosyası] dizin okunamadı: " + ex.Message); }
            return _gd;
        }
        static List<GdSayfa> GdSayfalar(int id)
        {
            if (_gdSayfa.TryGetValue(id, out var s)) return s; s = new List<GdSayfa>();
            try { string f = Path.Combine(GdDizin ?? "", id + ".json"); if (GdDizin != null && File.Exists(f)) s = JsonSerializer.Deserialize<List<GdSayfa>>(File.ReadAllText(f), Secenek) ?? s; }
            catch (Exception ex) { Console.WriteLine("[Personel Görev Dosyası] sayfa okunamadı: " + ex.Message); }
            _gdSayfa[id] = s; return s;
        }

        static long GdBoyut(int id) { try { var f = new FileInfo(Path.Combine(GdDizin ?? "", id + ".xlsx")); return GdDizin != null && f.Exists ? f.Length : 0; } catch { return 0; } }
        /// <summary>Ekran verisi: kişiler (kimlik + dosya özeti) ve görülebilen dosyaların bütün sayfaları.</summary>
        public static object GorevDosyaVeri(string kod)
        {
            string ad = OrnekVeri.KullaniciAdi(kod ?? ""); bool yon = Yonetici(kod); List<string> izinli; List<GmTanim> tanim;
            lock (Kilit) { var gd = Yukle(); izinli = (gd.KisiListesi ?? new List<string>()).ToList(); tanim = (gd.Tanimlar ?? new List<GmTanim>()).ToList(); }   // 10 Ara 2026: Sorumlu Olduğu Şirketler · Bağlı Yönetici · Vekil Personel = Görev Merkezi › Sorumluluk Kartı
            var kisiler = Kisiler().Where(k => (izinli.Count == 0 || izinli.Any(a => Esit(a, k.Ad))) && (yon || Esit(k.Ad, ad))).ToList();
            lock (GdKilit)
            {
                var l = GdYukle();
                return new
                {
                    success = true, kullanici = ad, yonetici = yon,
                    kisiler = kisiler.Select(k =>
                    {
                        var km = Kimlik(k.Ad); var d = l.FirstOrDefault(x => Esit(x.Kisi, k.Ad)); var t = tanim.FirstOrDefault(x => Esit(x.Personel, k.Ad));
                        return new
                        {
                            ad = k.Ad, birim = k.Birim, unvan = km.Unvan, gorev = km.Gorev, cati = km.Cati,
                            sirketler = t?.Sirketler ?? new List<string>(), destekSirketler = t?.DestekSirketler ?? new List<string>(), bagliYonetici = t?.Yonetici ?? "", vekil = t?.Vekil ?? "",
                            dosya = d == null ? null : new
                            {
                                id = d.Id, dosyaAdi = d.DosyaAdi, yukleyen = d.Yukleyen, zaman = d.Zaman.ToString("yyyy-MM-ddTHH:mm"), surum = d.Surum, sayfaSayisi = d.SayfaSayisi, gorevSayisi = d.GorevSayisi,
                                ilkZaman = (d.IlkZaman ?? (d.Surum <= 1 ? d.Zaman : (DateTime?)null))?.ToString("yyyy-MM-ddTHH:mm") ?? "", ilkYukleyen = d.IlkYukleyen ?? (d.Surum <= 1 ? d.Yukleyen : ""), boyut = GdBoyut(d.Id),
                                gecmis = (d.Gecmis.Count > 0 ? d.Gecmis : new List<GdSurum> { new GdSurum { Surum = d.Surum, DosyaAdi = d.DosyaAdi, Yukleyen = d.Yukleyen, Zaman = d.Zaman, SayfaSayisi = d.SayfaSayisi, GorevSayisi = d.GorevSayisi } })
                                    .OrderByDescending(g => g.Surum).Select(g => new { surum = g.Surum, dosyaAdi = g.DosyaAdi, yukleyen = g.Yukleyen, zaman = g.Zaman.ToString("yyyy-MM-ddTHH:mm"), sayfaSayisi = g.SayfaSayisi, gorevSayisi = g.GorevSayisi }),
                                sayfalar = GdSayfalar(d.Id).Select(s => new { ad = s.Ad, satirlar = s.Satirlar })
                            }
                        };
                    }).ToList()
                };
            }
        }

        /// <summary>Görev Merkezi verisine eklenir (EkVeri, 9 Ara 2026): kişi → görev dosyasının sayfaları. Sorumluluk Kartı ve Performans Karnesi dosyadaki Periyodik Raporlar ve
        /// Performans sayfalarını buradan CANLI gösterir (dosya yeniden yüklenince merkez de güncellenir). Yönetici herkesin, diğerleri yalnız kendi dosyasını alır.</summary>
        static object GorevDosyaEk(string ad, bool yon)
        {
            lock (GdKilit) { return GdYukle().Where(k => yon || Esit(k.Kisi, ad)).ToDictionary(k => k.Kisi, k => (object)new { zaman = k.Zaman.ToString("yyyy-MM-ddTHH:mm"), dosyaAdi = k.DosyaAdi, sayfalar = GdSayfalar(k.Id).Select(s => new { ad = s.Ad, satirlar = s.Satirlar }) }); }
        }

        /// <summary>Kişinin görev dosyasını (.xlsx) yükler; kişi boşsa dosyadaki ilk personel adından bulunur. Kişinin önceki dosyası yenisiyle DEĞİŞTİRİLİR (sürüm artar).</summary>
        public static (bool Ok, string Mesaj) GorevDosyaYukle(string kisi, string dosyaAdi, byte[] icerik, string kod)
        {
            if (!Yonetici(kod)) return (false, "Görev dosyasını yalnız yönetici yükler."); if (GdDizin == null) return (false, "Kayıt dizini tanımlı değil.");
            if (!string.Equals(Path.GetExtension(dosyaAdi ?? ""), ".xlsx", StringComparison.OrdinalIgnoreCase)) return (false, "Yalnız .xlsx dosyası yüklenir."); if (icerik == null || icerik.Length == 0) return (false, "Dosya boş.");
            var sayfalar = new List<GdSayfa>(); string bulunan = null; int gorev = 0;
            try
            {
                using var ms = new MemoryStream(icerik); using var wb = new ClosedXML.Excel.XLWorkbook(ms);
                foreach (var ws in wb.Worksheets)
                {
                    if (ws.Visibility != ClosedXML.Excel.XLWorksheetVisibility.Visible) continue; var r = ws.RangeUsed(); if (r == null) continue;
                    int sonSatir = Math.Min(3000, r.LastRow().RowNumber()), sonSutun = Math.Min(40, r.LastColumn().ColumnNumber()); var s = new GdSayfa { Ad = Kirp(ws.Name, 60) }; int cTanim = 0;
                    for (int n = 1; n <= sonSatir; n++)
                    {
                        var h = new List<string>(); for (int c = 1; c <= sonSutun; c++) h.Add(Kirp((ws.Cell(n, c).GetFormattedString() ?? "").Replace("\r", "").Trim(), 2000));
                        while (h.Count > 0 && h[h.Count - 1] == "") h.RemoveAt(h.Count - 1); s.Satirlar.Add(h);
                        if (bulunan == null) bulunan = h.Select(KisiTr).FirstOrDefault(x => x != null);
                        if (cTanim == 0) cTanim = h.FindIndex(x => TrBuyuk(x) == "GÖREV TANIMI") + 1; else if (h.Count >= cTanim && h[cTanim - 1] != "") gorev++;
                    }
                    while (s.Satirlar.Count > 0 && s.Satirlar[s.Satirlar.Count - 1].Count == 0) s.Satirlar.RemoveAt(s.Satirlar.Count - 1);
                    if (s.Satirlar.Count > 0) sayfalar.Add(s);
                }
            }
            catch (Exception ex) { Console.WriteLine("[Personel Görev Dosyası] dosya okunamadı: " + ex.Message); return (false, "Dosya okunamadı."); }
            if (sayfalar.Count == 0) return (false, "Dosyada dolu sayfa yok.");
            string ad = string.IsNullOrWhiteSpace(kisi) ? bulunan : KisiTr(kisi);
            if (ad == null) return (false, string.IsNullOrWhiteSpace(kisi) ? "Dosyada personel adı bulunamadı; Personel Listesi'nde kişinin satırındaki Yükle düğmesini kullanın." : $"{kisi}: personel listesinde bulunamadı.");
            lock (GdKilit)
            {
                var l = GdYukle(); var k = l.FirstOrDefault(x => Esit(x.Kisi, ad));
                if (k == null) { k = new GdKayit { Id = l.Select(x => x.Id).DefaultIfEmpty(0).Max() + 1, Kisi = ad }; l.Add(k); }
                if (k.Surum > 0 && k.Gecmis.Count == 0) k.Gecmis.Add(new GdSurum { Surum = k.Surum, DosyaAdi = k.DosyaAdi, Yukleyen = k.Yukleyen, Zaman = k.Zaman, SayfaSayisi = k.SayfaSayisi, GorevSayisi = k.GorevSayisi });   // geçmiş tutulmadan önceki son sürüm
                if (k.IlkZaman == null) { if (k.Surum == 0) { k.IlkZaman = DateTime.Now; k.IlkYukleyen = OrnekVeri.KullaniciAdi(kod ?? ""); } else if (k.Surum == 1) { k.IlkZaman = k.Zaman; k.IlkYukleyen = k.Yukleyen; } }
                k.DosyaAdi = Kirp(Path.GetFileName(dosyaAdi), 160); k.Yukleyen = OrnekVeri.KullaniciAdi(kod ?? ""); k.Zaman = DateTime.Now; k.Surum++; k.SayfaSayisi = sayfalar.Count; k.GorevSayisi = gorev; k.SayfaAdlari = sayfalar.Select(s => s.Ad).ToList();
                k.Gecmis.Add(new GdSurum { Surum = k.Surum, DosyaAdi = k.DosyaAdi, Yukleyen = k.Yukleyen, Zaman = k.Zaman, SayfaSayisi = k.SayfaSayisi, GorevSayisi = k.GorevSayisi }); if (k.Gecmis.Count > 50) k.Gecmis.RemoveAt(0);
                try
                {
                    Directory.CreateDirectory(GdDizin); File.WriteAllBytes(Path.Combine(GdDizin, k.Id + ".xlsx"), icerik);
                    File.WriteAllText(Path.Combine(GdDizin, k.Id + ".json"), JsonSerializer.Serialize(sayfalar, Secenek)); File.WriteAllText(Path.Combine(GdDizin, "dizin.json"), JsonSerializer.Serialize(l, Secenek));
                }
                catch (Exception ex) { Console.WriteLine("[Personel Görev Dosyası] kayıt yazılamadı: " + ex.Message); _gd = null; _gdSayfa.Clear(); return (false, "Dosya kaydedilemedi."); }
                _gdSayfa[k.Id] = sayfalar;
                return (true, $"{ad}: görev dosyası yüklendi · {sayfalar.Count} sayfa" + (gorev > 0 ? $" · {gorev} görev tanımı" : "") + (k.Surum > 1 ? $" · sürüm {k.Surum}" : "") + ".");
            }
        }

        /// <summary>Yüklenen özgün dosya (yönetici herkesin, diğerleri yalnız kendi dosyasını indirir).</summary>
        public static (string Yol, string Ad) GorevDosyaIndir(string kisi, string kod)
        {
            string ad = OrnekVeri.KullaniciAdi(kod ?? ""); if (!Yonetici(kod) && !Esit(ad, kisi)) return (null, null);
            lock (GdKilit) { var k = GdYukle().FirstOrDefault(x => Esit(x.Kisi, kisi)); if (k == null || GdDizin == null) return (null, null); string f = Path.Combine(GdDizin, k.Id + ".xlsx"); return File.Exists(f) ? (f, k.DosyaAdi) : (null, null); }
        }
    }
}
