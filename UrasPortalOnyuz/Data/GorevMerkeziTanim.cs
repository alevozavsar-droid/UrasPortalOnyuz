// ============================================================
// GÖREV MERKEZİ · BİRİM GÖREV TANIMLARI VE SORUMLULUKLARI — 8 Ara 2026
// Kullanıcı "Görev Tanımları - Muhasebe.xlsx" dosyasını yükledi ("muhasebe birimi görev tanımları ve sorumlulukları"): satır = görev tanımı
// (No · Görev Grubu · Görev Tanımı · Periyot · Otomasyon Durumu), kişi sütunları = sorumluluk matrisi (✓ sorumlu · — değil).
// GorevMerkezi sınıfının üçüncü parçası (aynı kayıt dosyası, aynı kilit). İçerik KODA GÖMÜLMEZ: ekrandaki "Excel'den Yükle" ile kayıt dosyasına alınır,
// yönetici satır ekler / düzenler / siler. Yükleme o departmanın bütün satırlarını dosyadakilerle değiştirir.
// Sabit görev kütüphanesinden (GorevMerkeziEk.cs) BAĞIMSIZDIR: bu liste görev açmaz; kimin neden sorumlu olduğunu gösterir (Sorumluluk Kartı'na yansır).
// ============================================================
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;

namespace WebApplication3.Data
{
    public class GmIsTanim
    {
        public int Id { get; set; } public int No { get; set; } public string Departman { get; set; } = "Muhasebe"; public string Grup { get; set; } = ""; public string Tanim { get; set; } = "";
        public List<string> Sorumlular { get; set; } = new List<string>(); public string Periyot { get; set; } = ""; public string Otomasyon { get; set; } = "";
    }

    public static partial class GorevMerkezi
    {
        partial class Depo_
        {
            public List<GmIsTanim> IsTanimlari { get; set; } = new List<GmIsTanim>(); public int SonIsTanimId { get; set; }
            /// <summary>Departman → matristeki kişi sütunlarının sırası (yüklenen dosyadaki sıra; sonradan eklenen kişi sona gelir).</summary>
            public Dictionary<string, List<string>> IsTanimKisiler { get; set; } = new Dictionary<string, List<string>>();
        }
        /// <summary>Portal veritabanı listesinde olmayan grup şirketleri: yalnız personel şirket sorumluluğunda (Sorumluluk Kartı) seçilir.</summary>
        static readonly string[] GrupSirketEk = { "Alv Filo", "DRN Global", "RGB Tekstil", "URS Makine", "Uras Baskı", "Asia Kimya" };   // Asia Kimya: 9 Ara 2026, Mesut Akıncı'nın sorumlu şirketi (kullanıcı)
        /// <summary>Şirket sorumluluğunda ayrı satır olmayan portal kayıtları: Uras Kimya A.Ş. = Uras Kimya (kullanıcı, 8 Ara 2026).</summary>
        static readonly string[] AyniSirket = { "Uras Kimya A.Ş." };
        static List<string> SorumluSirketler() { var l = OrnekVeri.Sirketler.Select(s => s.Display).Where(s => !AyniSirket.Any(a => Esit(a, s))).ToList(); foreach (string s in GrupSirketEk) if (!l.Any(x => Esit(x, s))) l.Add(s); return l; }
        /// <summary>Gelen şirket adlarını listedeki yazımına çevirir (ALV Kimya → Alv Kimya); listede olmayan ad atılır.</summary>
        static List<string> SirketSec(IEnumerable<string> gelen, List<string> tum) => (gelen ?? new List<string>()).Select(x => tum.FirstOrDefault(s => Esit(s, (x ?? "").Trim()))).Where(x => x != null).Distinct().ToList();
        public static readonly string[] OtomasyonDurumlari ={ "Tam Otomasyon", "Onay Kontrollü Otomasyon", "Kısmi Otomasyon", "Manuel İşlem" };
        static string TrBuyuk(string s) => string.Join(" ", (s ?? "").Split(new[] { ' ', '\t', '\r', '\n', ' ' }, StringSplitOptions.RemoveEmptyEntries)).ToUpper(Tr);
        /// <summary>Dosyadaki büyük harfli ad (AD SOYAD) → personel listesindeki yazımı; listede yoksa null.</summary>
        // 10 Ara 2026: Excel başlığı "ALIŞARLI" / "VU THI" (noktasız I) portal listesindeki "Alişarlı" / "Thi" ile eşleşsin — önce tam, sonra I / İ katlanarak aranır
        static string IKatla(string s) => TrBuyuk(s).Replace('İ', 'I');
        /// <summary>Görev tanımı (Excel) birimleri: merkez birimleri + Tedarik Zinciri'nin bölümleri (10 Ara 2026: Satınalma ve Depo ve Sevkiyat dosyaları ayrı yüklenir, biri öbürünü silmez).</summary>
        public static readonly string[] TanimBirimleri = Birimler.Concat(new[] { "Satınalma", "Depo ve Sevkiyat", "Teknik Hizmetler", "İhracat", "İç Piyasa Satış", "İdari İşler", "Kalite Güvence", "Kalite Kontrol", "Ar-Ge", "Makine Ve Boya Satış", "Tedarikçi Mutabakatı", "Hukuk", "İnşaat Ve Tesis", "İhracat Operasyon" }).ToArray();   // 10 Ara 2026: Aksel Güler + Mustafa Budak dosyası "İhracat Operasyon" — İhracat birimindeki 61 satır (Berkan, Sevgi) silinmesin   // 10 Ara 2026: Hukuk (Cüneyt Arda Ceylan) yeni birim; Cafer İpek (İnşaat Mühendisi) dosyası "İnşaat Ve Tesis" — Teknik Hizmetler'in 54 satırı silinmesin; Genel Yönetim → "Yönetim", İK → "İnsan Kaynakları" (mevcut birimler)   // 10 Ara 2026: Mesut Akıncı (Makine Ve Boya Satış) ve Ayşegül Zent Ula (Tedarikçi Mutabakatı) dosyaları ayrı birim — İç Piyasa Satış / Finans satırları silinmesin
        static string KisiTr(string ad) { string a = TrBuyuk(ad); if (a == "") return null; string k = Kisiler().FirstOrDefault(x => TrBuyuk(x.Ad) == a).Ad; if (k != null) return k; string f = IKatla(ad); var l = Kisiler().Where(x => IKatla(x.Ad) == f).Select(x => x.Ad).Distinct().ToList(); return l.Count == 1 ? l[0] : null; }
        static string BaslikTr(string s) => string.Join(" ", TrBuyuk(s).Split(' ').Select(p => p.Length <= 2 && p != "VE" ? p : string.Join("-", p.Split('-').Select(q => q.Length == 0 ? q : q.Substring(0, 1) + q.Substring(1).ToLower(Tr)))));   // 10 Ara 2026: tireli kelimenin her parçası büyük harfle ("AR-GE" → "Ar-Ge")
        static void IsTanimKisiEkle(Depo_ d, string departman, IEnumerable<string> kisiler)
        {
            if (!d.IsTanimKisiler.TryGetValue(departman, out var l)) { l = new List<string>(); d.IsTanimKisiler[departman] = l; }
            foreach (var k in kisiler) if (!l.Any(x => Esit(x, k))) l.Add(k);
        }
        static object IsTanimVeri(Depo_ d, string ad, string birim, bool yon)
        {
            bool Gor(GmIsTanim x) => yon || x.Sorumlular.Any(s => Esit(s, ad)) || (!string.IsNullOrEmpty(birim) && birim.IndexOf(x.Departman, StringComparison.OrdinalIgnoreCase) >= 0);
            var l = d.IsTanimlari.Where(Gor).OrderBy(x => x.Departman).ThenBy(x => x.No).ThenBy(x => x.Id).ToList(); var dep = l.Select(x => x.Departman).Distinct().ToList();
            return new
            {
                satirlar = l.Select(x => new { id = x.Id, no = x.No, departman = x.Departman, grup = x.Grup, tanim = x.Tanim, sorumlular = x.Sorumlular, periyot = x.Periyot, otomasyon = x.Otomasyon }).ToList(),
                kisiler = dep.ToDictionary(k => k, k => (d.IsTanimKisiler.TryGetValue(k, out var s) ? s : new List<string>()).Concat(l.Where(x => x.Departman == k).SelectMany(x => x.Sorumlular)).Distinct().ToList()),
                otomasyonlar = OtomasyonDurumlari
            };
        }
        /// <summary>tanimIsKaydet · tanimIsSil (yalnız yönetici; EkIslem içinden, merkez kilidi altında çağrılır).</summary>
        static (bool Ok, string Mesaj) IsTanimIslem(Depo_ d, GmEkIstek i, string islem)
        {
            if (islem == "tanimIsSil")
            {
                var e = d.IsTanimlari.FirstOrDefault(x => x.Id == i.Id); if (e == null) return (false, "Görev tanımı bulunamadı."); d.IsTanimlari.Remove(e); Kaydet(); return (true, $"{e.Departman} · {e.No} numaralı görev tanımı silindi.");
            }
            var x = i.IsTanim; if (x == null) return (false, "Tanım boş."); x.Departman = TanimBirimleri.FirstOrDefault(b => Esit(b, x.Departman)); if (x.Departman == null) return (false, "Departmanı seçin.");
            x.Grup = Kirp(x.Grup, 80); x.Tanim = Kirp(x.Tanim, 1000); x.Periyot = Kirp(x.Periyot, 80); x.Otomasyon = Kirp(x.Otomasyon, 60); if (x.Grup == "" || x.Tanim == "") return (false, "Görev grubunu ve görev tanımını yazın.");
            var kisiler = new List<string>();
            foreach (var s in x.Sorumlular ?? new List<string>()) { if (string.IsNullOrWhiteSpace(s)) continue; string k = KisiTr(s) ?? d.IsTanimlari.SelectMany(y => y.Sorumlular).FirstOrDefault(y => Esit(y, s)); if (k == null) return (false, $"{s}: personel listesinde bulunamadı."); if (!kisiler.Contains(k)) kisiler.Add(k); }
            x.Sorumlular = kisiler; var eski = d.IsTanimlari.FirstOrDefault(y => y.Id == x.Id);
            if (x.No <= 0) x.No = eski != null && eski.Departman == x.Departman ? eski.No : d.IsTanimlari.Where(y => y.Departman == x.Departman).Select(y => y.No).DefaultIfEmpty(0).Max() + 1;
            if (d.IsTanimlari.Any(y => y.Id != x.Id && y.Departman == x.Departman && y.No == x.No)) return (false, $"{x.Departman} departmanında {x.No} numaralı görev tanımı var.");
            if (eski == null) { x.Id = ++d.SonIsTanimId; d.IsTanimlari.Add(x); } else d.IsTanimlari[d.IsTanimlari.IndexOf(eski)] = x;
            IsTanimKisiEkle(d, x.Departman, x.Sorumlular); Kaydet(); return (true, $"{x.Departman} · {x.No}: görev tanımı kaydedildi.");
        }
        /// <summary>Excel (.xlsx) dosyasından bir departmanın görev tanımlarını yükler: başlık satırı "Görev Tanımı" sütununu içeren ilk satırdır; No · Görev Grubu · Görev Tanımı · Periyot ·
        /// Otomasyon Durumu dışındaki her başlık bir kişidir (hücrede ✓ / X / Evet / 1 = sorumlu). Departmanın mevcut satırları dosyadakilerle DEĞİŞTİRİLİR.</summary>
        public static (bool Ok, string Mesaj) TanimYukle(string departman, string dosyaAdi, byte[] icerik, string kod)
        {
            if (!Yonetici(kod)) return (false, "Görev tanımlarını yalnız yönetici yükler."); string ad = OrnekVeri.KullaniciAdi(kod ?? "");
            departman = TanimBirimleri.FirstOrDefault(b => Esit(b, departman)); if (departman == null) return (false, "Departmanı seçin.");
            if (!string.Equals(Path.GetExtension(dosyaAdi ?? ""), ".xlsx", StringComparison.OrdinalIgnoreCase)) return (false, "Yalnız .xlsx dosyası yüklenir."); if (icerik == null || icerik.Length == 0) return (false, "Dosya boş.");
            var satirlar = new List<GmIsTanim>(); var kisiSira = new List<string>(); var taninmayan = new List<string>();
            try
            {
                using var ms = new MemoryStream(icerik); using var wb = new ClosedXML.Excel.XLWorkbook(ms);
                var ws = wb.Worksheets.FirstOrDefault(); var r = ws?.RangeUsed(); if (r == null) return (false, "Dosyada dolu satır yok.");
                int sut = Math.Min(60, r.ColumnCount()), basSatir = 0; string H(int row, int c) => (r.Row(row).Cell(c).GetFormattedString() ?? "").Trim();
                for (int n = 1; n <= Math.Min(15, r.RowCount()) && basSatir == 0; n++) for (int c = 1; c <= sut; c++) if (TrBuyuk(H(n, c)) == "GÖREV TANIMI") { basSatir = n; break; }
                if (basSatir == 0) return (false, "Başlık satırı bulunamadı: \"Görev Tanımı\" sütunu olmalı.");
                int cNo = 0, cGrup = 0, cTanim = 0, cPer = 0, cOto = 0; var cKisi = new List<(int C, string Ad)>();
                for (int c = 1; c <= sut; c++)
                {
                    string b = TrBuyuk(H(basSatir, c)); if (b == "") continue;
                    if (b == "NO" || b == "SIRA" || b == "SIRA NO") cNo = c; else if (b == "GÖREV GRUBU") cGrup = c; else if (b == "GÖREV TANIMI") cTanim = c; else if (b == "PERİYOT") cPer = c; else if (b.StartsWith("OTOMASYON")) cOto = c;
                    else { string k = KisiTr(b); if (k == null) { k = BaslikTr(b); taninmayan.Add(k); } cKisi.Add((c, k)); kisiSira.Add(k); }
                }
                if (cGrup == 0) return (false, "\"Görev Grubu\" sütunu bulunamadı.");
                var isaret = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { "✓", "✔", "☑", "X", "EVET", "1", "+", "VAR" };
                for (int n = basSatir + 1; n <= r.RowCount(); n++)
                {
                    string tanim = Kirp(H(n, cTanim), 1000); if (tanim == "") continue; if (TrBuyuk(H(n, cGrup)).StartsWith("TOPLAM") || TrBuyuk(tanim).StartsWith("TOPLAM")) continue;   // 10 Ara 2026: dosya sonundaki "TOPLAM GÖREV" sayım satırı görev değildir
                    int no = 0; if (cNo > 0) { string v = H(n, cNo).Replace(',', '.'); if (double.TryParse(v, NumberStyles.Any, CultureInfo.InvariantCulture, out double dn)) no = (int)Math.Round(dn); }
                    if (no <= 0 || satirlar.Any(s => s.No == no)) no = satirlar.Select(s => s.No).DefaultIfEmpty(0).Max() + 1;
                    satirlar.Add(new GmIsTanim { No = no, Departman = departman, Grup = Kirp(H(n, cGrup), 80), Tanim = tanim, Periyot = cPer > 0 ? Kirp(H(n, cPer), 80) : "", Otomasyon = cOto > 0 ? Kirp(H(n, cOto), 60) : "", Sorumlular = cKisi.Where(k => isaret.Contains(TrBuyuk(H(n, k.C)))).Select(k => k.Ad).Distinct().ToList() });
                }
            }
            catch (Exception ex) { Console.WriteLine("[Görev Merkezi] görev tanımı dosyası okunamadı: " + ex.Message); return (false, "Dosya okunamadı."); }
            if (satirlar.Count == 0) return (false, "Dosyada görev tanımı satırı yok.");
            lock (Kilit)
            {
                var d = Yukle(); int eski = d.IsTanimlari.RemoveAll(x => x.Departman == departman); foreach (var s in satirlar) { s.Id = ++d.SonIsTanimId; d.IsTanimlari.Add(s); }
                d.IsTanimKisiler[departman] = kisiSira.Distinct().ToList(); Kaydet();
                int sorumsuz = satirlar.Count(s => s.Sorumlular.Count == 0);
                Console.WriteLine($"[Görev Merkezi] {departman} görev tanımları yüklendi: {satirlar.Count} satır · {kisiSira.Count} kişi · {ad}");
                return (true, $"{departman}: {satirlar.Count} görev tanımı yüklendi · {kisiSira.Distinct().Count()} kişi{(eski > 0 ? $" · önceki {eski} satır değiştirildi" : "")}{(sorumsuz > 0 ? $" · {sorumsuz} satırda sorumlu yok" : "")}{(taninmayan.Count > 0 ? " · personel listesinde bulunamayan: " + string.Join(", ", taninmayan.Distinct()) : "")}.");
            }
        }
    }
}
