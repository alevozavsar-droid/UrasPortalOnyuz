// ============================================================
// VERGİ VE SGK RAPORU — EK İŞLEVLER (1 Ara 2026, kullanıcı: "hepsini, tüm maddeleri düzelt; kusursuz, kurumsal, modern bir rapor olmalı")
//   VergiRaporKayit'in ikinci parçası (aynı depo, aynı kilit, aynı günlük):
//   · Beyan verildi / kayıt onayı (giren ile onaylayan ayrı kişi olmalı) · kayıt belgeleri (tahakkuk fişi, dekont) → Kontrol Listesi sekmesi
//   · Bordrodan Getir: Konsolide İK Paneli bordrosundan (PersonelMaliyetOrnek) SGK ve Muhtasar'ın personel gelir + damga vergisi kalemleri — GERÇEK kaynak (portaldaki bordro dönemleri)
//   · Nakit Akış: aylık vergi / SGK tahakkuku da Planlı Ödemeler'e gönderilir (anahtar "VRG-K{kayıt}|001"); Nakit Akış'ta ÖDENDİ olan satır buraya ödeme olarak geri yazılır (çift yönlü)
//   · Tanımlar: gecikme zammı aylık oranı (kullanıcı girer; varsayılan YOK), yükümlülük sorumluları · Bütçe / ciro / geçen yıl · Muhasebe mutabakatı (hesap bakiyesi elle girilir; portalda gerçek mizan kaynağı yok)
//   · SGK teşvik özeti (İK Paneli teşvik kataloğu × şirket seçimi; yararlanılan / yararlanılmayan tutar) · Uyarılar (ana sayfa bildirim zili; yalnız gerçek kayıtlar)
// ============================================================
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;

namespace WebApplication3.Data
{
    public static partial class VergiRaporKayit
    {
        public class SorumluAyar { public string Yukumluluk { get; set; } public string Kisi { get; set; } }
        public class ButceSatir { public int Yil { get; set; } public int Ay { get; set; } public decimal? Butce { get; set; } public decimal? Ciro { get; set; } public decimal? GecenYil { get; set; } public bool Ornek { get; set; } public string Giren { get; set; } public DateTime Zaman { get; set; } }
        public class Mutabakat { public int Id { get; set; } public string Sirket { get; set; } public string Hesap { get; set; } public string Tarih { get; set; } public decimal Bakiye { get; set; } public string Not { get; set; } public bool Ornek { get; set; } public string Giren { get; set; } public DateTime Zaman { get; set; } }

        static int YeniBelgeId(Depo_ d) => d.Yapilandirmalar.SelectMany(x => x.Belgeler).Concat(d.Kayitlar.SelectMany(x => x.Belgeler)).Select(x => x.Id).DefaultIfEmpty(0).Max() + 1;
        static decimal KalanOf(Kayit k) => (k.Tahakkuk ?? 0) + (k.Ceza ?? 0) - k.Odemeler.Where(o => o.Tur != "Sayılmaz").Sum(o => o.Tutar);
        /// <summary>Borcun izlendiği ana hesap (mutabakat): SGK → 361, kurumlar vergisi → 370, yapılandırma → 368, öbür vergiler → 360.</summary>
        static string BorcHesap(Kayit k) => k.Tip == "yap" ? "368" : k.Yukumluluk.StartsWith("SGK") ? "361" : k.Yukumluluk.StartsWith("Kurumlar") ? "370" : "360";

        /// <summary>Kaydın vadesi: girilen kesin vade, yoksa takvim vadesi (vade günü; hafta sonu / resmi tatilde izleyen ilk iş günü). Otomatik vadesi olmayan yükümlülükte boş.</summary>
        static string TakvimVade(Depo_ d, Kayit k)
        {
            if (!string.IsNullOrEmpty(k.Vade)) return k.Vade; if (!string.IsNullOrEmpty(k.NakitVade)) return k.NakitVade;
            if (k.Tip != "cari" || k.Ay < 1 || k.Ay > 12 || k.Yil < 2000) return "";
            string y = k.Yukumluluk ?? "";
            int gun = y.StartsWith("KDV 1") ? 28 : y.StartsWith("KDV 2") ? 25 : y.StartsWith("Muhtasar") || y.StartsWith("Damga") ? 26 : y.StartsWith("Geçici") ? 17 : y.StartsWith("SGK") || y.StartsWith("Kurumlar") || y.StartsWith("Motorlu") || y.StartsWith("Emlak") ? 0 : -1;
            if (gun < 0) return "";
            var t = gun == 0 ? new DateTime(k.Yil, k.Ay, DateTime.DaysInMonth(k.Yil, k.Ay)) : new DateTime(k.Yil, k.Ay, gun); var tat = new HashSet<string>(d.Tatiller.Select(x => x.Tarih));
            while (t.DayOfWeek == DayOfWeek.Saturday || t.DayOfWeek == DayOfWeek.Sunday || tat.Contains(t.ToString("yyyy-MM-dd"))) t = t.AddDays(1);
            return t.ToString("yyyy-MM-dd");
        }

        // ---------- beyan / onay ----------
        public class KayitIslemIstek { public KayitIstek Kayit { get; set; } public string Islem { get; set; } }
        /// <summary>islem: beyan · beyanKaldir · onay · onayKaldir. Onay kuralı: kaydı giren / son düzelten kişi kendi kaydını onaylayamaz; kayıt düzeltilince onay düşer.</summary>
        public static string KayitIslem(KayitIslemIstek g, string kisi)
        {
            if (g?.Kayit == null) return "Kayıt okunamadı.";
            lock (Kilit)
            {
                var d = Yukle(); var (k, yeniK, hata) = BulYaDaAc(d, g.Kayit, kisi); if (hata != null) return hata;
                { string kh = KilitHata(d, k); if (kh != null) { if (yeniK) d.Kayitlar.Remove(k); return kh; } }   // kilitli rapor ayında beyan / onay işaretleri değişmez
                switch (g.Islem)
                {
                    case "beyan": if (k.BeyanVeren != null) return "Beyan zaten verildi olarak işaretli."; k.BeyanVeren = kisi; k.BeyanZamani = DateTime.Now; Gunluk(d, kisi, "Beyan Verildi", k, "Beyanname verildi olarak işaretlendi."); break;
                    case "beyanKaldir": k.BeyanVeren = null; k.BeyanZamani = null; Gunluk(d, kisi, "Beyan İşaretini Kaldırma", k, "Beyan verildi işareti kaldırıldı."); break;
                    case "onay":
                        if (k.Tahakkuk == null) return "Tahakkuk girilmemiş kayıt onaylanamaz.";
                        if (k.Onaylayan != null) return "Kayıt zaten onaylı.";
                        if ((k.Guncelleyen ?? k.Giren) == kisi) return "Kaydı giren / son düzelten kişi kendi kaydını onaylayamaz; onayı başka bir kullanıcı vermeli.";
                        k.Onaylayan = kisi; k.OnayZamani = DateTime.Now; Gunluk(d, kisi, "Kayıt Onayı", k, $"Tahakkuk {Para(k.Tahakkuk)} onaylandı (giren {k.Giren})."); break;
                    case "onayKaldir": if (k.Onaylayan == null) return "Kayıt onaylı değil."; Gunluk(d, kisi, "Onayı Kaldırma", k, $"Onay kaldırıldı (onaylayan {k.Onaylayan}, {k.OnayZamani:dd.MM.yyyy HH:mm})."); k.Onaylayan = null; k.OnayZamani = null; break;
                    default: return "İşlem tanınmadı.";
                }
                Yaz();
            }
            return null;
        }

        // ---------- kayıt belgeleri (tahakkuk fişi, ödeme dekontu …) ----------
        public static string KayitBelgeEkle(KayitIstek slot, string ad, string tur, byte[] icerik, string kisi)
        {
            if (icerik == null || icerik.Length == 0) return "Dosya seçilmedi."; if (icerik.Length > 25_000_000) return "Dosya 25 MB'tan büyük olamaz.";
            string uz = Path.GetExtension(ad ?? "").ToLowerInvariant(); if (uz != ".pdf" && uz != ".png" && uz != ".jpg" && uz != ".jpeg") return "Yalnız PDF ya da resim (PNG / JPG) yüklenebilir.";
            if (BelgeKlasor == null) return "Belge klasörü tanımlı değil.";
            lock (Kilit)
            {
                var d = Yukle(); var (k, _, hata) = BulYaDaAc(d, slot, kisi); if (hata != null) return hata;
                int id = YeniBelgeId(d); string dosya = $"kayit{k.Id:00000}-b{id:000}{uz}";
                Directory.CreateDirectory(BelgeKlasor); File.WriteAllBytes(Path.Combine(BelgeKlasor, dosya), icerik);
                k.Belgeler.Add(new Belge { Id = id, Ad = Kirp(Path.GetFileName(ad), 160), Dosya = dosya, Tur = Kirp(tur, 60) == "" ? "Tahakkuk Fişi" : Kirp(tur, 60), Boyut = icerik.Length, Yukleyen = kisi, YuklemeZamani = DateTime.Now });
                Gunluk(d, kisi, "Belge Yükleme", k, $"{Kirp(tur, 60)}: {Path.GetFileName(ad)} ({icerik.Length / 1024} KB) yüklendi."); Yaz();
            }
            return null;
        }
        public static (string Yol, string Ad) BelgeBul2(int id)
        {
            lock (Kilit) { var d = Yukle(); var b = d.Yapilandirmalar.SelectMany(x => x.Belgeler).Concat(d.Kayitlar.SelectMany(x => x.Belgeler)).FirstOrDefault(x => x.Id == id); return b == null || BelgeKlasor == null ? (null, null) : (Path.Combine(BelgeKlasor, b.Dosya), b.Ad); }
        }
        /// <summary>islem: onay · onayKaldir · sil — yapılandırma ve kayıt belgeleri için ortak. Belgeyi yükleyen kişi kendi belgesini onaylayamaz.</summary>
        public static string BelgeIslem2(int id, string islem, string kisi)
        {
            lock (Kilit)
            {
                var d = Yukle(); var p = d.Yapilandirmalar.FirstOrDefault(x => x.Belgeler.Any(b => b.Id == id)); var k = p == null ? d.Kayitlar.FirstOrDefault(x => x.Belgeler.Any(b => b.Id == id)) : null;
                if (p == null && k == null) return "Belge bulunamadı."; var liste = p != null ? p.Belgeler : k.Belgeler; var b = liste.First(x => x.Id == id);
                if (k != null && islem != "onay") { string kh = KilitHata(d, k); if (kh != null) return kh; }   // kilitli rapor ayında belge silinmez, onayı kaldırılmaz (onaylanabilir)
                if (islem == "onay") { if (b.Onaylayan != null) return "Belge zaten onaylı."; if (b.Yukleyen == kisi) return "Belgeyi yükleyen kişi kendi belgesini onaylayamaz; onayı başka bir kullanıcı vermeli."; b.Onaylayan = kisi; b.OnayZamani = DateTime.Now; }
                else if (islem == "onayKaldir") { b.Onaylayan = null; b.OnayZamani = null; }
                else if (islem == "sil") { liste.Remove(b); try { File.Delete(Path.Combine(BelgeKlasor, b.Dosya)); } catch { /* dosya yoksa yoksay */ } }
                else return "İşlem tanınmadı.";
                string olay = islem == "onay" ? "Belge Onayı" : islem == "sil" ? "Belge Silme" : "Belge Onayını Kaldırma", detay = $"{b.Tur}: {b.Ad} (yükleyen {b.Yukleyen}, {b.YuklemeZamani:dd.MM.yyyy HH:mm})";
                if (k != null) Gunluk(d, kisi, olay, k, detay); else { Gunluk(d, kisi, olay, null, $"{p.Ad}: {detay}"); var ol = d.Gunluk[d.Gunluk.Count - 1]; ol.Sirket = p.Sirket; ol.Yukumluluk = p.Ad; }
                Yaz();
            }
            return null;
        }

        // ---------- Nakit Akış: aylık tahakkuklar (kayıt bazında) + geri yazma ----------
        public class KayitAktarSatir { public int Id { get; set; } public string Vade { get; set; } }
        public class KayitAktarIstek { public List<KayitAktarSatir> Satirlar { get; set; } public bool Aktar { get; set; } public string Sirket { get; set; } }
        public static string KayitAnahtar(int id) => $"VRG-K{id}|001";
        /// <summary>İşaretli kayıtların Nakit Akış satırlarını yazar / kaldırır. Kilit DIŞINDA çağrılır (Nakit Akış kendi kilidini alır). Dönen: (yazılan, kaldırılan, tanımsız şirketler).</summary>
        static (int Yaz, int Kal, List<string> Tanimsiz) NakitSenkronKayit(List<Kayit> kayitlar, string kisi)
        {
            int yaz = 0, kal = 0; var tanimsiz = new List<string>();
            foreach (var k in kayitlar)
            {
                string anahtar = KayitAnahtar(k.Id), sir = string.IsNullOrEmpty(k.NakitSirket) ? k.Sirket : k.NakitSirket; decimal kalan = KalanOf(k);
                bool tanimli = CekAkibetOrnek.Sirketler.Any(s => s.Ad == sir), tarihVar = DateTime.TryParseExact(k.NakitVade, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var vade);
                if (k.NakitAkis && !tanimli) { tanimsiz.Add(sir); continue; }
                if (k.NakitAkis && kalan > 0 && tarihVar)
                {
                    var (m, _) = NakitAkisOrnek.KrediTaksitiYaz(CekAkibetOrnek.DbName(sir), anahtar, k.Kurum == "SGK" ? "SGK" : k.Kurum == "Belediye" ? "Belediye" : k.Kurum == "Gümrük" ? "Gümrük İdaresi" : "Vergi Dairesi (GİB)", $"{k.Yukumluluk} · {k.Donem}", string.IsNullOrEmpty(k.FisNo) ? $"{k.Yukumluluk} · {k.Donem}" : k.FisNo, Math.Round(kalan, 2), vade, $"Vergi ve SGK Raporu{(sir == k.Sirket ? "" : $" ({k.Sirket} adına)")}", kisi);
                    if (m != null) { m.U_BagliBelgeTipi = "Vergi / SGK Tahakkuku"; m.U_AliciHesapAdi = $"{k.Yukumluluk} · {k.Donem}"; yaz++; }
                }
                else { var m = NakitAkisOrnek.KrediSatiri(anahtar); if (m != null && m.U_Durum != "ÖDENDİ" && NakitAkisOrnek.KrediTaksitiKaldir(anahtar, kisi) != null) kal++; }
            }
            return (yaz, kal, tanimsiz.Distinct().ToList());
        }
        public static string NakitAktarKayit(KayitAktarIstek g, string kisi, out string mesaj)
        {
            mesaj = null; var ids = (g?.Satirlar ?? new List<KayitAktarSatir>()).Where(x => x != null).ToList(); if (ids.Count == 0) return "Satır seçilmedi.";
            List<Kayit> sec; int ornekAtlanan = 0;
            lock (Kilit)
            {
                var d = Yukle(); sec = d.Kayitlar.Where(k => k.Tip != "yap" && ids.Any(x => x.Id == k.Id)).ToList(); if (sec.Count == 0) return "Seçili satırlarda kayıt yok; önce tahakkuk girilmeli.";
                // ÖRNEK kayıt gerçek nakit planına karışmaz: Nakit Akış'a yalnız gerçek kayıt gönderilir
                if (g.Aktar) { int ornek = sec.RemoveAll(k => k.Ornek); if (sec.Count == 0) return "Örnek kayıtlar Nakit Akış Planlama'ya gönderilemez; yalnız gerçek kayıtlar gönderilir."; if (ornek > 0) ornekAtlanan = ornek; }
                foreach (var k in sec)
                {
                    k.NakitAkis = g.Aktar;
                    if (g.Aktar)
                    {
                        var s = ids.First(x => x.Id == k.Id); string v = !string.IsNullOrEmpty(k.Vade) ? k.Vade : (TarihMi(s.Vade, out var sv) && sv != "" ? sv : TakvimVade(d, k)); if (v == "" || string.CompareOrdinal(v, DateTime.Today.ToString("yyyy-MM-dd")) < 0) v = DateTime.Today.ToString("yyyy-MM-dd"); k.NakitVade = v;   // vadesi geçmiş / vadesiz borç bugünün tarihiyle planlanır
                        if (!NakitteTanimli(k.Sirket)) { if (!string.IsNullOrWhiteSpace(g.Sirket)) k.NakitSirket = g.Sirket.Trim(); else if (string.IsNullOrEmpty(k.NakitSirket) && OdeyenOf(d, k.Sirket) != null) k.NakitSirket = OdeyenOf(d, k.Sirket); }
                    }
                }
            }
            var (yaz, kal, tanimsiz) = NakitSenkronKayit(sec, kisi);
            lock (Kilit)
            {
                var d = Yukle(); foreach (var k in sec.Where(k => k.NakitAkis && tanimsiz.Contains(string.IsNullOrEmpty(k.NakitSirket) ? k.Sirket : k.NakitSirket))) k.NakitAkis = false;
                Gunluk(d, kisi, g.Aktar ? "Nakit Akışa Gönderme" : "Nakit Akıştan Geri Alma", null, g.Aktar ? $"{yaz} tahakkuk Planlı Ödemeler'e yazıldı (onay bekliyor): " + string.Join(" ; ", sec.Take(12).Select(k => $"{k.Sirket} {k.Yukumluluk} {k.Donem}")) + (sec.Count > 12 ? " …" : "") : $"{kal} ödenmemiş satır Nakit Akış'tan kaldırıldı.");
                Yaz();
            }
            if (g.Aktar && yaz == 0 && tanimsiz.Count > 0) return $"{string.Join(", ", tanimsiz)} Nakit Akış Planlama'da tanımlı şirket değil; ödeyen şirket seçilmeli.";
            mesaj = g.Aktar ? $"{yaz} tahakkuk Nakit Akış Planlama › Planlı Ödemeler'e gönderildi; orada onaylanınca rapora geçer." + (tanimsiz.Count > 0 ? $" Gönderilemeyen: {string.Join(", ", tanimsiz)} (ödeyen şirket seçilmeli)." : "") + (sec.Count - yaz - tanimsiz.Count > 0 ? " Kalan borcu ya da vadesi olmayan satırlar atlandı." : "") + (ornekAtlanan > 0 ? $" {ornekAtlanan} örnek kayıt gönderilmedi." : "") : $"{kal} satır Nakit Akış'tan geri alındı.";
            return null;
        }
        /// <summary>Açılış: Nakit Akış'a gönderilmiş aylık tahakkuk satırlarını yeniden yazar (yapılandırma taksitleri AcilisSenkron'da).</summary>
        public static void AcilisSenkronKayit()
        {
            List<Kayit> l; lock (Kilit) l = Yukle().Kayitlar.Where(k => k.Tip != "yap" && k.NakitAkis).ToList();
            if (l.Count > 0) NakitSenkronKayit(l, "sistem");
        }
        /// <summary>ÇİFT YÖNLÜ BAĞ: Nakit Akış Planlama'da ÖDENDİ olan vergi satırı bu rapora ödeme olarak yazılır (satır başına bir kez; Odeme.NakitDoc ile eşlenir). Veri paketinden önce çağrılır.</summary>
        public static void NakitGeriYaz()
        {
            var odenen = NakitAkisOrnek.KrediSatirlari("VRG-").Where(m => m.U_Durum == "ÖDENDİ").ToList(); if (odenen.Count == 0) return;
            lock (Kilit)
            {
                var d = Yukle(); bool degisti = false;
                foreach (var m in odenen)
                {
                    string a = m.U_KrediTaksit ?? ""; Kayit k = null; int cizgi = a.IndexOf('|'); if (cizgi < 5) continue;
                    if (a.StartsWith("VRG-K")) { if (int.TryParse(a.Substring(5, cizgi - 5), out int id)) k = d.Kayitlar.FirstOrDefault(x => x.Id == id); }
                    else if (int.TryParse(a.Substring(4, cizgi - 4), out int yap) && int.TryParse(a.Substring(cizgi + 1), out int no)) k = d.Kayitlar.FirstOrDefault(x => x.Tip == "yap" && x.YapId == yap && x.TaksitNo == no);
                    if (k == null || k.Odemeler.Any(o => o.NakitDoc == m.DocEntry)) continue;
                    decimal tutar = Math.Round(m.U_OdenenTutar ?? m.U_Tutar ?? 0, 2); if (tutar <= 0) continue;
                    var od = new Odeme { Id = d.Kayitlar.SelectMany(x => x.Odemeler).Select(x => x.Id).DefaultIfEmpty(0).Max() + 1, NakitDoc = m.DocEntry, Tarih = (m.U_OdenmeTarihi ?? DateTime.Today).ToString("yyyy-MM-dd"), Tutar = tutar, Tur = "Nakit", Kanal = string.IsNullOrEmpty(m.U_BankaHesabi) ? "Nakit Akış Planlama" : m.U_BankaHesabi, BelgeNo = string.IsNullOrEmpty(m.U_DekontNo) ? $"NA-{m.DocEntry}" : m.U_DekontNo, Aciklama = "Nakit Akış Planlama'da ödendi olarak işaretlendi", Giren = "Nakit Akış Planlama", Zaman = DateTime.Now };
                    k.Odemeler.Add(od); degisti = true;
                    Gunluk(d, "Nakit Akış Planlama", "Ödeme Kaydı (Nakit Akış)", k, $"{TarihYaz(od.Tarih)} · {Para(od.Tutar)} · {od.Kanal} · Belge {od.BelgeNo} · Nakit Akış satırı {m.DocEntry}");
                }
                if (degisti) Yaz();
            }
        }
        /// <summary>Gönderilmiş bütün satırların Nakit Akış'taki durumu (yapılandırma taksitleri + aylık tahakkuklar): anahtar → Onay Bekliyor · Planlandı · Ödendi.</summary>
        public static Dictionary<string, string> NakitDurumlari2()
        {
            var s = new Dictionary<string, string>();
            foreach (var m in NakitAkisOrnek.KrediSatirlari("VRG-")) s[m.U_KrediTaksit] = m.U_Durum == "ÖDENDİ" ? "Ödendi" : m.U_TalepDurumu == "Onay Bekliyor" ? "Onay Bekliyor" : (m.U_Durum ?? "Planlandı");
            return s;
        }

        // ---------- tanımlar: gecikme zammı oranı, sorumlular ----------
        public class TanimIstek { public bool OranGonderildi { get; set; } public decimal? GecikmeOrani { get; set; } public List<SorumluAyar> Sorumlular { get; set; } }
        public static string TanimKaydet(TanimIstek g, string kisi)
        {
            if (g == null) return "Tanım okunamadı.";
            if (g.OranGonderildi && g.GecikmeOrani.HasValue && (g.GecikmeOrani < 0 || g.GecikmeOrani > 20)) return "Aylık gecikme zammı oranı % 0 ile % 20 arasında olmalı.";
            lock (Kilit)
            {
                var d = Yukle(); var fark = new List<string>();
                if (g.OranGonderildi && d.GecikmeOrani != g.GecikmeOrani) { fark.Add($"Aylık gecikme zammı oranı: {(d.GecikmeOrani.HasValue ? "% " + d.GecikmeOrani.Value.ToString("0.##", Tr) : "—")} → {(g.GecikmeOrani.HasValue ? "% " + g.GecikmeOrani.Value.ToString("0.##", Tr) : "—")}"); d.GecikmeOrani = g.GecikmeOrani; }
                if (g.Sorumlular != null)
                {
                    var yeni = g.Sorumlular.Where(x => x != null && !string.IsNullOrWhiteSpace(x.Yukumluluk) && !string.IsNullOrWhiteSpace(x.Kisi)).GroupBy(x => Kirp(x.Yukumluluk, 80)).Select(x => new SorumluAyar { Yukumluluk = x.Key, Kisi = Kirp(x.Last().Kisi, 80) }).ToList();
                    foreach (var s in yeni.Where(s => d.Sorumlular.FirstOrDefault(x => x.Yukumluluk == s.Yukumluluk)?.Kisi != s.Kisi)) fark.Add($"Sorumlu · {s.Yukumluluk}: {s.Kisi}");
                    foreach (var s in d.Sorumlular.Where(s => yeni.All(x => x.Yukumluluk != s.Yukumluluk))) fark.Add($"Sorumlu · {s.Yukumluluk}: kaldırıldı");
                    d.Sorumlular = yeni;
                }
                if (fark.Count > 0) { Gunluk(d, kisi, "Tanım Değişikliği", null, string.Join(" · ", fark)); Yaz(); }
            }
            return null;
        }

        // ---------- bütçe / ciro / geçen yıl ----------
        public class ButceIstek { public int Yil { get; set; } public List<ButceSatir> Satirlar { get; set; } }
        public static string ButceKaydet(ButceIstek g, string kisi)
        {
            if (g == null || g.Yil < 2000 || g.Yil > 2100) return "Yıl geçersiz.";
            var l = (g.Satirlar ?? new List<ButceSatir>()).Where(x => x != null && x.Ay >= 1 && x.Ay <= 12).ToList();
            if (l.Any(x => new[] { x.Butce, x.Ciro, x.GecenYil }.Any(v => v.HasValue && (v < 0 || v > 1_000_000_000_000m)))) return "Tutarlar 0 ya da daha büyük olmalı.";
            lock (Kilit)
            {
                var d = Yukle(); d.Butceler.RemoveAll(x => x.Yil == g.Yil);
                foreach (var x in l.Where(x => x.Butce.HasValue || x.Ciro.HasValue || x.GecenYil.HasValue)) d.Butceler.Add(new ButceSatir { Yil = g.Yil, Ay = x.Ay, Butce = x.Butce, Ciro = x.Ciro, GecenYil = x.GecenYil, Giren = kisi, Zaman = DateTime.Now });
                Gunluk(d, kisi, "Bütçe Kaydı", null, $"{g.Yil}: bütçe {Para(l.Sum(x => x.Butce ?? 0))} · ciro {Para(l.Sum(x => x.Ciro ?? 0))} · geçen yıl {Para(l.Sum(x => x.GecenYil ?? 0))}"); Yaz();
            }
            return null;
        }

        // ---------- muhasebe mutabakatı (hesap bakiyesi elle girilir) ----------
        public static string MutabakatKaydet(Mutabakat g, string kisi)
        {
            if (g == null) return "Kayıt okunamadı."; string sirket = Kirp(g.Sirket, 60), hesap = Kirp(g.Hesap, 30);
            if (!Sirketler.Contains(sirket)) return "Şirket seçilmeli."; if (hesap == "") return "Hesap seçilmeli.";
            if (string.IsNullOrWhiteSpace(g.Tarih) || !TarihMi(g.Tarih, out var tarih)) return "Bakiye tarihi girilmeli.";
            if (Math.Abs(g.Bakiye) > 1_000_000_000_000m) return "Bakiye çok büyük.";
            lock (Kilit)
            {
                var d = Yukle(); var m = d.Mutabakatlar.FirstOrDefault(x => x.Sirket == sirket && x.Hesap == hesap && x.Tarih == tarih);
                if (m == null) { m = new Mutabakat { Id = d.Mutabakatlar.Count == 0 ? 1 : d.Mutabakatlar.Max(x => x.Id) + 1, Sirket = sirket, Hesap = hesap, Tarih = tarih }; d.Mutabakatlar.Add(m); }
                string eski = m.Giren == null ? "—" : Para(m.Bakiye); m.Bakiye = Math.Round(g.Bakiye, 2); m.Not = Kirp(g.Not, 300); m.Ornek = false; m.Giren = kisi; m.Zaman = DateTime.Now;
                Gunluk(d, kisi, "Mutabakat Bakiyesi", null, $"{sirket} · {hesap} · {TarihYaz(tarih)}: muhasebe bakiyesi {eski} → {Para(m.Bakiye)}"); d.Gunluk[d.Gunluk.Count - 1].Sirket = sirket; Yaz();
            }
            return null;
        }
        public static string MutabakatSil(SilIstek g, string kisi)
        {
            lock (Kilit) { var d = Yukle(); var m = d.Mutabakatlar.FirstOrDefault(x => x.Id == (g?.Id ?? 0)); if (m == null) return "Kayıt bulunamadı."; d.Mutabakatlar.Remove(m); Gunluk(d, kisi, "Mutabakat Silme", null, $"{m.Sirket} · {m.Hesap} · {TarihYaz(m.Tarih)} · {Para(m.Bakiye)} silindi."); d.Gunluk[d.Gunluk.Count - 1].Sirket = m.Sirket; Yaz(); }
            return null;
        }

        // ---------- BORDRODAN GETİR (Konsolide İK Paneli) ----------
        /// <summary>İK şirket adı → rapor şirketi ("Selvi Kimya" → "Selvi", "ALV Kimya" → "Alv Kimya"); eşleşmezse null.</summary>
        static string SirketEsle(string ik)
        {
            string s = (ik ?? "").Trim(); if (s == "") return null; var l = Sirketler;
            return l.FirstOrDefault(x => string.Equals(x, s, StringComparison.OrdinalIgnoreCase)) ?? l.FirstOrDefault(x => string.Equals(x + " Kimya", s, StringComparison.OrdinalIgnoreCase));
        }
        public static List<string> BordroDonemleri() { try { return PersonelMaliyetOrnek.Donemler.Keys.OrderByDescending(x => x).ToList(); } catch { return new List<string>(); } }
        /// <summary>Takvim satırının kaydı: gerçek kayıt varsa onu döner; örnek kayıt varsa siler (gerçek veri örneğin yerine geçer) ve yenisini açar.</summary>
        static Kayit SlotAc(Depo_ d, string sirket, int yil, int ay, string yuk, string kurum, string donem, string kisi)
        {
            var k = d.Kayitlar.FirstOrDefault(x => x.Tip == "cari" && !x.Elle && x.Sirket == sirket && x.Yil == yil && x.Ay == ay && x.Yukumluluk == yuk);
            if (k != null && !k.Ornek) { k.Guncelleyen = kisi; k.GuncellemeZamani = DateTime.Now; if (k.Onaylayan != null) { k.Onaylayan = null; k.OnayZamani = null; } return k; }
            if (k != null) d.Kayitlar.Remove(k);
            k = new Kayit { Id = d.Kayitlar.Count == 0 ? 1 : d.Kayitlar.Max(x => x.Id) + 1, Tip = "cari", Sirket = sirket, Yil = yil, Ay = ay, Yukumluluk = yuk, Kurum = kurum, Donem = donem, Giren = kisi, GirisZamani = DateTime.Now };
            d.Kayitlar.Add(k); return k;
        }
        public class BordroIstek { public string Donem { get; set; } }
        public static string BordroGetir(BordroIstek g, string kisi, out string mesaj)
        {
            mesaj = null; var liste = PersonelMaliyetOrnek.ListeDonem(g?.Donem); if (liste == null) return "Bordro dönemi bulunamadı.";
            if (!DateTime.TryParseExact(g.Donem + "-01", "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var dt)) return "Bordro dönemi okunamadı.";
            var rapor = dt.AddMonths(1); int yil = rapor.Year, ay = rapor.Month; string donemAd = $"{AyAdlari[dt.Month - 1]} {dt.Year}", belgeNo = "İK-" + g.Donem, belgeTarih = new DateTime(dt.Year, dt.Month, DateTime.DaysInMonth(dt.Year, dt.Month)).ToString("yyyy-MM-dd");
            // bordro hesabı kilit dışında (İK Paneli kendi verisini kullanır); yalnız SGK matrahı olan (bordrolu) kişiler
            var kisiler = liste.Select(p => new { p, h = p.Hesap }).Where(x => x.h.SgkMatrahi > 0).ToList();
            var ozet = kisiler.GroupBy(x => SirketEsle(x.p.SgkIsvereni)).Where(x => x.Key != null).Select(x => new { sirket = x.Key, n = x.Count(), matrah = x.Sum(y => y.h.SgkMatrahi), isci = x.Sum(y => y.h.SgkIsciToplam), isveren = x.Sum(y => y.h.SgkIsverenToplam), tesvik = x.Sum(y => y.h.TesvikIndirimi), gv = x.Sum(y => y.h.GvTutari), gvMatrah = x.Sum(y => y.h.GvMatrahi), dv = x.Sum(y => y.h.DvTutari), dvMatrah = x.Sum(y => y.h.DamgaMatrahi) }).ToList();
            var atlanan = kisiler.Where(x => SirketEsle(x.p.SgkIsvereni) == null).Select(x => x.p.SgkIsvereni).Distinct().ToList();
            if (ozet.Count == 0) return "Bu dönemde rapor şirketleriyle eşleşen bordro kaydı yok.";
            lock (Kilit)
            {
                var d = Yukle(); int belgeId = d.Kayitlar.SelectMany(x => x.Dayanaklar).Select(x => x.Id).DefaultIfEmpty(0).Max();
                { string kh = KilitHata(d, yil, ay); if (kh != null) return kh; }
                foreach (var o in ozet)
                {
                    string kaynak = $"Konsolide İK Paneli bordrosu · {donemAd} · {o.n} kişi";
                    // SGK
                    var s = SlotAc(d, o.sirket, yil, ay, "SGK (İşsizlik Dahil)", "SGK", donemAd, kisi);
                    var hs = new HesapDetay { Sablon = "SGK (İşsizlik Dahil)", Not = kaynak, Hesaplayan = kisi, Zaman = DateTime.Now };
                    hs.Kalemler.Add(new Kalem { Ad = "SGK Primi İşçi Payı (İşsizlik Dahil)", Isaret = 1, Tutar = Math.Round(o.isci, 2), Hesap = "361" }); hs.Kalemler.Add(new Kalem { Ad = "SGK Primi İşveren Payı (İşsizlik Dahil)", Isaret = 1, Tutar = Math.Round(o.isveren, 2), Hesap = "361" });
                    if (o.tesvik > 0) hs.Kalemler.Add(new Kalem { Ad = "Teşvik / İndirim", Isaret = -1, Tutar = Math.Round(o.tesvik, 2), Hesap = "361" });
                    hs.Sonuc = Math.Round(hs.Kalemler.Sum(x => x.Isaret * x.Tutar), 2); s.Hesap = hs; s.Tahakkuk = Math.Max(0m, hs.Sonuc); s.Kaynak = "Bordro"; s.Aciklama = kaynak;
                    s.Dayanaklar.RemoveAll(x => (x.BelgeNo ?? "").StartsWith("İK-"));
                    s.Dayanaklar.Add(new Dayanak { Id = ++belgeId, Tur = "SGK Aylık Prim ve Hizmet Belgesi", Kalem = "SGK Primi İşçi Payı (İşsizlik Dahil)", BelgeNo = belgeNo, Tarih = belgeTarih, Cari = $"Personel (Bordro · {o.n} Kişi)", Aciklama = "Prime esas kazanç üzerinden işçi payı", Matrah = Math.Round(o.matrah, 2), Tutar = Math.Round(o.isci, 2), Hesap = "361", Giren = kisi, Zaman = DateTime.Now });
                    s.Dayanaklar.Add(new Dayanak { Id = ++belgeId, Tur = "SGK Aylık Prim ve Hizmet Belgesi", Kalem = "SGK Primi İşveren Payı (İşsizlik Dahil)", BelgeNo = belgeNo, Tarih = belgeTarih, Cari = $"Personel (Bordro · {o.n} Kişi)", Aciklama = "Prime esas kazanç üzerinden işveren payı", Matrah = Math.Round(o.matrah, 2), Tutar = Math.Round(o.isveren, 2), Hesap = "361", Giren = kisi, Zaman = DateTime.Now });
                    if (o.tesvik > 0) s.Dayanaklar.Add(new Dayanak { Id = ++belgeId, Tur = "SGK Aylık Prim ve Hizmet Belgesi", Kalem = "Teşvik / İndirim", BelgeNo = belgeNo, Tarih = belgeTarih, Cari = "Şirket Teşvik Ve İndirimleri (İK Paneli)", Aciklama = "Seçili teşviklerin indirimi (tahakkuktan düşülür)", Tutar = -Math.Round(o.tesvik, 2), Hesap = "361", Giren = kisi, Zaman = DateTime.Now });
                    Gunluk(d, kisi, "Bordrodan Getirme", s, $"{kaynak}: işçi {Para(o.isci)} + işveren {Para(o.isveren)}{(o.tesvik > 0 ? " − teşvik " + Para(o.tesvik) : "")} = {Para(s.Tahakkuk)}");
                    // Muhtasar: yalnız personel gelir + damga vergisi kalemleri bordrodan; öbür kalemler (kira, serbest meslek, huzur hakkı …) olduğu gibi kalır
                    var m = SlotAc(d, o.sirket, yil, ay, "Muhtasar (Stopaj)", "GİB", donemAd, kisi);
                    var hm = m.Hesap ?? new HesapDetay { Sablon = "Muhtasar (Stopaj)" }; hm.Kalemler.RemoveAll(x => x.Ad == MuhtasarKalemleri[0] || x.Ad == MuhtasarKalemleri[1]);
                    hm.Kalemler.Add(new Kalem { Ad = MuhtasarKalemleri[0], Isaret = 1, Tutar = Math.Round(o.gv, 2), Hesap = "360" }); hm.Kalemler.Add(new Kalem { Ad = MuhtasarKalemleri[1], Isaret = 1, Tutar = Math.Round(o.dv, 2), Hesap = "360" });
                    hm.Kalemler = hm.Kalemler.OrderBy(x => { int i = Array.IndexOf(MuhtasarKalemleri, x.Ad); return i < 0 ? 99 : i; }).ToList();
                    hm.Sonuc = Math.Round(hm.Kalemler.Sum(x => x.Isaret * x.Tutar), 2); hm.Devreden = 0m; hm.Not = string.IsNullOrEmpty(hm.Not) || hm.Not.StartsWith("Konsolide") ? kaynak : hm.Not + " · " + kaynak; hm.Hesaplayan = kisi; hm.Zaman = DateTime.Now;
                    m.Hesap = hm; m.Tahakkuk = Math.Max(0m, hm.Sonuc); m.Kaynak = "Bordro"; if (string.IsNullOrEmpty(m.Aciklama)) m.Aciklama = kaynak;
                    m.Dayanaklar.RemoveAll(x => (x.BelgeNo ?? "").StartsWith("İK-"));
                    m.Dayanaklar.Add(new Dayanak { Id = ++belgeId, Tur = "Ücret Bordrosu", Kalem = MuhtasarKalemleri[0], BelgeNo = belgeNo, Tarih = belgeTarih, Cari = $"Personel (Bordro · {o.n} Kişi)", Aciklama = $"{donemAd} ücret gelir vergisi stopajı (asgari ücret istisnası düşülmüş)", Matrah = Math.Round(o.gvMatrah, 2), Tutar = Math.Round(o.gv, 2), Hesap = "360", Giren = kisi, Zaman = DateTime.Now });
                    m.Dayanaklar.Add(new Dayanak { Id = ++belgeId, Tur = "Ücret Bordrosu", Kalem = MuhtasarKalemleri[1], BelgeNo = belgeNo, Tarih = belgeTarih, Cari = $"Personel (Bordro · {o.n} Kişi)", Aciklama = $"{donemAd} ücret ödemeleri damga vergisi", Matrah = Math.Round(o.dvMatrah, 2), Tutar = Math.Round(o.dv, 2), Hesap = "360", Giren = kisi, Zaman = DateTime.Now });
                    Gunluk(d, kisi, "Bordrodan Getirme", m, $"{kaynak}: personel gelir vergisi {Para(o.gv)} + personel damga vergisi {Para(o.dv)} → muhtasar tahakkuku {Para(m.Tahakkuk)}");
                }
                Yaz();
            }
            mesaj = $"{donemAd} bordrosu işlendi: {ozet.Count} şirketin SGK ve Muhtasar (personel gelir + damga vergisi) tahakkuku {AyAdlari[ay - 1]} {yil} rapor ayına yazıldı ({string.Join(", ", ozet.Select(x => x.sirket))})." + (atlanan.Count > 0 ? $" Rapor şirketiyle eşleşmeyen: {string.Join(", ", atlanan)}." : "");
            return null;
        }

        // ---------- SGK teşvik özeti (İK Paneli kataloğu × şirket seçimi; en yeni bordro dönemi) ----------
        public static object TesvikOzet()
        {
            try
            {
                string donem = PersonelMaliyetOrnek.EnYeniDonem; var liste = PersonelMaliyetOrnek.ListeDonem(donem); if (liste == null) return new { donem = "", satirlar = new object[0] };
                var kisiler = liste.Select(p => new { p, h = p.Hesap }).Where(x => x.h.SgkMatrahi > 0).ToList(); var satirlar = new List<object>();
                foreach (var gr in kisiler.GroupBy(x => x.p.SgkIsvereni))
                    foreach (var t in PersonelTesvikOrnek.Tesvikler)
                    {
                        decimal tutar = 0m; int n = 0;
                        if (t.Hesap == "Evet")
                            foreach (var x in gr)
                            {
                                bool emekli = x.h.IsciSgdp > 0 || x.h.IsvSgdp > 0; if (emekli && !t.Emekliye) continue; if (t.Kapsam == "Engelli" && x.p.OzelDurum != "Engelli") continue;
                                decimal v = 0m; if (t.Puan > 0) v += (t.Kapsam == "Engelli" ? Math.Min(x.h.SgkMatrahi, BordroParametre.AsgariBrut) : x.h.SgkMatrahi) * t.Puan / 100m; if (t.AylikTutar > 0) v += t.AylikTutar * Math.Min(30m, Math.Max(0m, x.p.PrimGun)) / 30m;
                                if (v > 0) { tutar += v; n++; }
                            }
                        satirlar.Add(new { sirket = gr.Key, kod = t.Kod, ad = t.Ad, tur = t.Tur, dayanak = t.Dayanak, hesap = t.Hesap, secili = PersonelTesvikOrnek.Uygulanir(gr.Key, t.Kod), tutar = Math.Round(tutar, 2), kisi = n, toplamKisi = gr.Count() });
                    }
                return new { donem, satirlar };
            }
            catch (Exception ex) { return new { donem = "", hata = ex.Message, satirlar = new object[0] }; }
        }

        // ---------- uyarılar (ana sayfa bildirim zili): yalnız GERÇEK kayıtlar; örnek kayıt bildirim üretmez ----------
        public static List<(string Baslik, string Mesaj, DateTime Zaman, string Url)> Uyarilar(int enCok = 6)
        {
            var s = new List<(string, string, DateTime, string)>();
            try
            {
                lock (Kilit)
                {
                    var d = Yukle(); var bugun = DateTime.Today;
                    var acik = d.Kayitlar.Where(k => !k.Ornek && (k.Tip == "cari" || k.Tip == "yap") && KalanOf(k) > 0).Select(k => new { k, v = TakvimVade(d, k) }).Where(x => x.v != "").Select(x => new { x.k, vade = DateTime.ParseExact(x.v, "yyyy-MM-dd", CultureInfo.InvariantCulture) }).ToList();
                    foreach (var gr in acik.Where(x => x.vade < bugun).GroupBy(x => x.k.Sirket + " · " + x.k.Yukumluluk).OrderByDescending(x => x.Sum(y => KalanOf(y.k))))
                        s.Add(("Vadesi geçmiş, ödemesi girilmemiş vergi / SGK kalemi", $"{gr.Key}: {gr.Count()} kalem · {Para(gr.Sum(y => KalanOf(y.k)))} · en eski vade {gr.Min(y => y.vade):dd.MM.yyyy}", gr.Min(y => y.vade), gr.First().k.Tip == "yap" ? "/VergiRaporu?sekme=yap" : "/VergiRaporu?sekme=kontrol"));
                    foreach (var x in acik.Where(x => x.vade >= bugun && (x.vade - bugun).Days <= 7).OrderBy(x => x.vade))
                        s.Add(("Vadesi yaklaşan vergi / SGK ödemesi", $"{x.k.Sirket} · {x.k.Yukumluluk} · {x.k.Donem}: {Para(KalanOf(x.k))} · vade {x.vade:dd.MM.yyyy} ({(x.vade - bugun).Days} gün)", DateTime.Now, x.k.Tip == "yap" ? "/VergiRaporu?sekme=yap" : "/VergiRaporu?sekme=kontrol"));
                }
            }
            catch { /* bildirim üretilemezse zil boş kalır */ }
            return s.Take(enCok).ToList();
        }

        public static object PaketEk()
        {
            lock (Kilit) { var d = Yukle(); return new { sorumlular = d.Sorumlular.ToList(), gecikmeOrani = d.GecikmeOrani, butceler = d.Butceler.ToList(), mutabakatlar = d.Mutabakatlar.ToList(), bordroDonemleri = BordroDonemleri(), kullanicilar = OrnekVeri.Kullanicilar.Select(x => x.Ad).OrderBy(x => x).ToList() }; }
        }

        // ---------- örnek veri ekleri (OrnekYukle / OrnekSil içinden; kilit alınmış halde) ----------
        static void OrnekEkSil(Depo_ d) { d.Butceler.RemoveAll(x => x.Ornek); d.Mutabakatlar.RemoveAll(x => x.Ornek); OrnekMaliSil(d); }
        static void OrnekEk(Depo_ d, Random rnd, int yil)
        {
            decimal Aralik(decimal alt, decimal ust) => alt + (ust - alt) * (decimal)rnd.NextDouble();
            var ornek = d.Kayitlar.Where(k => k.Ornek && k.Tip == "cari" && k.Yil == yil).ToList();
            // beyan / onay işaretleri: tahakkuku olan örnek kayıtta beyan verilmiş; çoğu başka bir kullanıcı tarafından onaylanmış
            foreach (var k in ornek.Where(k => k.Tahakkuk != null))
            {
                k.BeyanVeren = k.Giren; k.BeyanZamani = k.GirisZamani;
                if (k.Ay <= 11 && rnd.NextDouble() < 0.82) { k.Onaylayan = OrnekKisiler.Where(x => x != k.Giren).ElementAt(rnd.Next(OrnekKisiler.Length - 1)); k.OnayZamani = k.GirisZamani.AddDays(1).AddHours(rnd.Next(1, 6)); }
            }
            OrnekEkSil(d);
            OrnekMali(d, rnd, yil);   // örnek mali veriler (simülasyon · çeyreklik · yıl sonu); silme adımından SONRA eklenir
            decimal ort = ornek.Where(k => k.Ay <= 11).Sum(k => (k.Tahakkuk ?? 0) + (k.Ceza ?? 0)) / 11m;
            for (int ay = 1; ay <= 12; ay++)
            {
                if (d.Butceler.Any(x => x.Yil == yil && x.Ay == ay)) continue;
                decimal tah = ay <= 11 ? ornek.Where(k => k.Ay == ay).Sum(k => (k.Tahakkuk ?? 0) + (k.Ceza ?? 0)) : ort; if (tah <= 0) tah = ort;
                d.Butceler.Add(new ButceSatir { Yil = yil, Ay = ay, Butce = Math.Round(tah * Aralik(0.9m, 1.1m), 0), Ciro = Math.Round(tah * Aralik(9m, 13m), 0), GecenYil = Math.Round(tah * Aralik(0.68m, 0.86m), 0), Ornek = true, Giren = OrnekKisiler[0], Zaman = new DateTime(yil, 1, 10, 10, 0, 0) });
            }
            int mid = d.Mutabakatlar.Count == 0 ? 0 : d.Mutabakatlar.Max(x => x.Id); string tarih = new DateTime(yil, 11, 30).ToString("yyyy-MM-dd");
            foreach (var gr in ornek.GroupBy(k => k.Sirket + "|" + BorcHesap(k)).Where(x => x.Sum(KalanOf) > 0).Take(14))
            {
                string[] p = gr.Key.Split('|'); decimal kalan = Math.Round(gr.Sum(KalanOf), 2), fark = rnd.NextDouble() < 0.55 ? 0m : Math.Round(kalan * Aralik(-0.06m, 0.08m), 2);
                if (d.Mutabakatlar.Any(x => !x.Ornek && x.Sirket == p[0] && x.Hesap == p[1])) continue;
                d.Mutabakatlar.Add(new Mutabakat { Id = ++mid, Sirket = p[0], Hesap = p[1], Tarih = tarih, Bakiye = kalan + fark, Not = fark == 0 ? "Örnek · mizanla uyumlu" : "Örnek · fark araştırılacak", Ornek = true, Giren = OrnekKisiler[rnd.Next(OrnekKisiler.Length)], Zaman = new DateTime(yil, 12, 1, 9, 30, 0) });
            }
        }
    }
}
