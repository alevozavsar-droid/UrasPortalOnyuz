// ============================================================
// VERGİ VE SGK RAPORU — YÖNETİM VE KONTROL (1 Ara 2026; değerlendirme sonrası kullanıcı: "hepsini sıra ile yap")
//   VergiRaporKayit'in üçüncü parçası (aynı depo, aynı kilit, aynı günlük):
//   · Yetkiler: Yönetici · Giriş ve Onay · Giriş · Onay · Görüntüleme. Tanım YOKKEN herkes tam yetkilidir (eski davranış bozulmaz); ilk Yönetici atanınca kurallar işler.
//       gir = tahakkuk / ödeme / belge / hesaplama / bütçe / mutabakat girişi · onay = kayıt ve belge onayı · sil = kayıt ve yapılandırma silme · yonet = ayarlar, yetkiler, dönem kilidi, örnek veri
//   · Dönem kilidi: kilitli rapor ayında tahakkuk düzeltme, kayıt / ödeme / kaynak belge silme ve beyan-onay işaretleri kapanır; ödeme ve dekont eklenebilir (ödeme kapanıştan sonra da gelir).
//   · Şirket tanımları: raporda gizle (ana listedeki çift / kapsam dışı adlar), Nakit Akış Planlama'da ödeyen şirket (Nakit Akış'ta tanımlı olmayan şirketler için varsayılan).
//   · Gecikme zammı oran tarihçesi (oran değiştikçe geçmiş dönem kendi oranıyla hesaplanır; oranları kullanıcı girer — varsayılan yoktur).
//   · Toplu ödeme girişi (seçili satırların kalan borcu tek tarih / kanal ile kapatılır) · Nakit Akış'a öneri (açık gerçek borçlar Planlı Ödemeler'e; orada onaylanınca rapora geçer).
// ============================================================
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;

namespace WebApplication3.Data
{
    public static partial class VergiRaporKayit
    {
        public class YetkiAyar { public string Kisi { get; set; } public string Rol { get; set; } }
        public class DonemKilit { public int Yil { get; set; } public int Ay { get; set; } public string Kilitleyen { get; set; } public DateTime Zaman { get; set; } }
        public class SirketAyar { public string Sirket { get; set; } public bool Gizle { get; set; } public string Odeyen { get; set; } }
        public class OranDonem { public string Baslangic { get; set; } public decimal Oran { get; set; } }
        public static readonly string[] Roller = { "Yönetici", "Giriş ve Onay", "Giriş", "Onay", "Görüntüleme" };

        // ---------- yetki ----------
        /// <summary>Rapor rolü: Ayarlar'daki tanım; tanımı olmayan kişi için portal yetkisi "B" (Bakış · salt okunur) ise Görüntüleme; hiç tanım yoksa herkes Yönetici (eski davranış), tanım varsa listede olmayan Görüntüleme.</summary>
        static string RolOf(Depo_ d, string kisi)
        {
            string tanim = d.Yetkiler.FirstOrDefault(x => x.Kisi == kisi)?.Rol; if (tanim != null) return tanim;
            if (OrnekVeri.Kullanicilar.Any(k => k.Ad == kisi && k.Yetki == "B")) return "Görüntüleme";
            return d.Yetkiler.Count == 0 ? "Yönetici" : "Görüntüleme";
        }
        static bool Yapabilir(string rol, string eylem) => rol == "Yönetici" || (eylem == "gir" && (rol == "Giriş" || rol == "Giriş ve Onay")) || (eylem == "onay" && (rol == "Onay" || rol == "Giriş ve Onay"));
        /// <summary>eylem: gir · onay · sil · yonet. Yetki varsa null, yoksa kullanıcıya gösterilecek mesaj.</summary>
        public static string YetkiHata(string kisi, string eylem)
        {
            lock (Kilit) { var d = Yukle(); string rol = RolOf(d, kisi); return Yapabilir(rol, eylem) ? null : $"Bu işlem için yetkiniz yok (rolünüz: {rol}). Yetkiler Ayarlar sekmesindeki Yetkiler bölümünden tanımlanır."; }
        }
        public class YetkiIstek { public List<YetkiAyar> Yetkiler { get; set; } }
        public static string YetkiKaydet(YetkiIstek g, string kisi)
        {
            var yeni = (g?.Yetkiler ?? new List<YetkiAyar>()).Where(x => x != null && !string.IsNullOrWhiteSpace(x.Kisi) && Roller.Contains(x.Rol)).GroupBy(x => Kirp(x.Kisi, 80)).Select(x => new YetkiAyar { Kisi = x.Key, Rol = x.Last().Rol }).OrderBy(x => Array.IndexOf(Roller, x.Rol)).ThenBy(x => x.Kisi).ToList();
            if (yeni.Count > 0 && !yeni.Any(x => x.Rol == "Yönetici")) return "En az bir Yönetici tanımlanmalı; aksi halde ayarları kimse değiştiremez.";
            lock (Kilit)
            {
                var d = Yukle(); var fark = new List<string>();
                foreach (var y in yeni) { string eski = d.Yetkiler.FirstOrDefault(x => x.Kisi == y.Kisi)?.Rol; if (eski != y.Rol) fark.Add($"{y.Kisi}: {eski ?? "—"} → {y.Rol}"); }
                foreach (var e in d.Yetkiler.Where(e => yeni.All(x => x.Kisi != e.Kisi))) fark.Add($"{e.Kisi}: {e.Rol} → kaldırıldı");
                if (fark.Count == 0) return null;
                d.Yetkiler = yeni; Gunluk(d, kisi, "Yetki Değişikliği", null, string.Join(" · ", fark) + (yeni.Count == 0 ? " (tanım kalmadı: herkes tam yetkili)" : "")); Yaz();
            }
            return null;
        }

        // ---------- dönem kilidi ----------
        public class KilitIstek { public int Yil { get; set; } public int Ay { get; set; } public bool Kilitle { get; set; } }
        public static string DonemKilitle(KilitIstek g, string kisi)
        {
            if (g == null || g.Yil < 2000 || g.Yil > 2100 || g.Ay < 1 || g.Ay > 12) return "Rapor yılı / ayı geçersiz.";
            lock (Kilit)
            {
                var d = Yukle(); var kl = d.Kilitler.FirstOrDefault(x => x.Yil == g.Yil && x.Ay == g.Ay); string ad = $"{AyAdlari[g.Ay - 1]} {g.Yil}";
                if (g.Kilitle)
                {
                    if (kl != null) return $"{ad} zaten kilitli.";
                    d.Kilitler.Add(new DonemKilit { Yil = g.Yil, Ay = g.Ay, Kilitleyen = kisi, Zaman = DateTime.Now });
                    Gunluk(d, kisi, "Dönem Kilitleme", null, $"{ad} rapor ayı kilitlendi: tahakkuk düzeltme, silme ve kaynak belge değişikliği kapandı (ödeme ve dekont eklenebilir).");
                }
                else
                {
                    if (kl == null) return $"{ad} kilitli değil.";
                    d.Kilitler.Remove(kl); Gunluk(d, kisi, "Dönem Kilidini Açma", null, $"{ad} rapor ayının kilidi açıldı (kilitleyen {kl.Kilitleyen}, {kl.Zaman:dd.MM.yyyy HH:mm}).");
                }
                Yaz();
            }
            return null;
        }
        static string KilitHata(Depo_ d, int yil, int ay)
        {
            var kl = d.Kilitler.FirstOrDefault(x => x.Yil == yil && x.Ay == ay);
            return kl == null ? null : $"{(ay >= 1 && ay <= 12 ? AyAdlari[ay - 1] : ay.ToString())} {yil} rapor ayı kilitli (kilitleyen {kl.Kilitleyen}, {kl.Zaman:dd.MM.yyyy}); değişiklik için yöneticinin kilidi açması gerekir.";
        }
        /// <summary>Kayıt kilitli bir rapor ayına aitse hata mesajı (yalnız aylık takvim kayıtları; yapılandırma taksiti ve geçmiş dönem borcu dönem kilidine bağlı değildir).</summary>
        static string KilitHata(Depo_ d, Kayit k) => k == null || k.Tip != "cari" ? null : KilitHata(d, k.Yil, k.Ay);

        // ---------- şirket tanımları ----------
        public class SirketAyarIstek { public List<SirketAyar> Satirlar { get; set; } public bool? NakitOtomatik { get; set; } }
        /// <summary>Raporda görünen şirketler (Ayarlar › Şirketler'de gizlenenler hariç).</summary>
        public static List<string> GorunenSirketler()
        {
            lock (Kilit) { var d = Yukle(); var gizli = new HashSet<string>(d.SirketAyarlari.Where(x => x.Gizle).Select(x => x.Sirket)); return Sirketler.Where(s => !gizli.Contains(s)).ToList(); }
        }
        static bool NakitteTanimli(string sirket) => CekAkibetOrnek.Sirketler.Any(s => s.Ad == sirket);
        static string OdeyenOf(Depo_ d, string sirket) { string o = d.SirketAyarlari.FirstOrDefault(x => x.Sirket == sirket)?.Odeyen; return string.IsNullOrWhiteSpace(o) ? null : o; }
        public static string SirketAyarKaydet(SirketAyarIstek g, string kisi)
        {
            if (g == null) return "Şirket tanımı okunamadı.";
            var tum = Sirketler; var yeni = (g.Satirlar ?? new List<SirketAyar>()).Where(x => x != null && tum.Contains(x.Sirket)).GroupBy(x => x.Sirket).Select(x => x.Last()).Select(x => new SirketAyar { Sirket = x.Sirket, Gizle = x.Gizle, Odeyen = Kirp(x.Odeyen, 60) }).Where(x => x.Gizle || x.Odeyen != "").ToList();
            foreach (var x in yeni.Where(x => x.Odeyen != "")) if (!NakitteTanimli(x.Odeyen)) return $"{x.Odeyen} Nakit Akış Planlama'da tanımlı şirket değil; ödeyen şirket olarak seçilemez.";
            if (tum.All(s => yeni.Any(x => x.Sirket == s && x.Gizle))) return "Bütün şirketler gizlenemez.";
            lock (Kilit)
            {
                var d = Yukle(); var fark = new List<string>();
                if (g.Satirlar != null)
                {
                    foreach (var x in yeni.Where(x => x.Gizle)) if (d.Kayitlar.Any(k => k.Sirket == x.Sirket && !k.Ornek)) return $"{x.Sirket} şirketinin gerçek kaydı var; raporda gizlenemez.";
                    foreach (var s in tum)
                    {
                        var e = d.SirketAyarlari.FirstOrDefault(x => x.Sirket == s); var y = yeni.FirstOrDefault(x => x.Sirket == s);
                        bool eg = e?.Gizle ?? false, yg = y?.Gizle ?? false; string eo = string.IsNullOrEmpty(e?.Odeyen) ? "—" : e.Odeyen, yo = string.IsNullOrEmpty(y?.Odeyen) ? "—" : y.Odeyen;
                        if (eg != yg) fark.Add($"{s}: {(yg ? "raporda gizlendi" : "raporda gösteriliyor")}"); if (eo != yo) fark.Add($"{s} · ödeyen şirket: {eo} → {yo}");
                    }
                    d.SirketAyarlari = yeni;
                }
                if (g.NakitOtomatik.HasValue && g.NakitOtomatik.Value != d.NakitOtomatik) { d.NakitOtomatik = g.NakitOtomatik.Value; fark.Add("Nakit Akış'a otomatik öneri: " + (d.NakitOtomatik ? "açıldı" : "kapatıldı")); }
                if (fark.Count > 0) { Gunluk(d, kisi, "Şirket Tanımı Değişikliği", null, string.Join(" · ", fark)); Yaz(); }
            }
            return null;
        }

        // ---------- gecikme zammı oran tarihçesi ----------
        public class OranIstek { public List<OranDonem> Oranlar { get; set; } }
        public static string OranKaydet(OranIstek g, string kisi)
        {
            var yeni = new List<OranDonem>();
            foreach (var x in (g?.Oranlar ?? new List<OranDonem>()).Where(x => x != null))
            {
                if (string.IsNullOrWhiteSpace(x.Baslangic) || !TarihMi(x.Baslangic, out var t) || t == "") return "Oranın başlangıç tarihi girilmeli.";
                if (x.Oran < 0 || x.Oran > 20) return "Aylık gecikme zammı oranı % 0 ile % 20 arasında olmalı.";
                if (yeni.Any(y => y.Baslangic == t)) return $"{TarihYaz(t)} başlangıç tarihi iki kez girilmiş.";
                yeni.Add(new OranDonem { Baslangic = t, Oran = x.Oran });
            }
            yeni = yeni.OrderBy(x => x.Baslangic).ToList();
            lock (Kilit)
            {
                var d = Yukle(); string yaz(List<OranDonem> l) => l.Count == 0 ? "—" : string.Join(" ; ", l.Select(x => $"{TarihYaz(x.Baslangic)}: % {x.Oran.ToString("0.##", Tr)}"));
                string eski = yaz(d.Oranlar), yeniM = yaz(yeni); if (eski == yeniM) return null;
                d.Oranlar = yeni; Gunluk(d, kisi, "Tanım Değişikliği", null, $"Gecikme zammı oran tarihçesi: {eski} → {yeniM}"); Yaz();
            }
            return null;
        }

        // ---------- toplu ödeme ----------
        public class TopluOdemeIstek { public List<int> Idler { get; set; } public string Tarih { get; set; } public string Tur { get; set; } public string Kanal { get; set; } public string BelgeNo { get; set; } public string KarsiKod { get; set; } public string Aciklama { get; set; } }
        /// <summary>Seçili kayıtların KALAN borcu kadar ödeme yazar (her kayda ayrı ödeme satırı, ortak tarih / tür / kanal / belge). Kalanı olmayan kayıt atlanır.</summary>
        public static string TopluOdeme(TopluOdemeIstek g, string kisi, out string mesaj)
        {
            mesaj = null; var ids = (g?.Idler ?? new List<int>()).Distinct().ToList(); if (ids.Count == 0) return "Satır seçilmedi.";
            if (string.IsNullOrWhiteSpace(g.Tarih) || !TarihMi(g.Tarih, out var tarih) || tarih == "") return "Ödeme tarihi girilmeli.";
            string tur = OdemeTurleri.Contains(g.Tur) && g.Tur != "Sayılmaz" ? g.Tur : null; if (tur == null) return "Ödeme türü Banka / Kasa, Mahsup ya da Başka Şirket olmalı.";
            lock (Kilit)
            {
                var d = Yukle(); int sira = d.Kayitlar.SelectMany(x => x.Odemeler).Select(x => x.Id).DefaultIfEmpty(0).Max(), n = 0; decimal top = 0m;
                foreach (var k in d.Kayitlar.Where(k => ids.Contains(k.Id)).ToList())
                {
                    decimal kalan = Math.Round(KalanOf(k), 2); if (kalan <= 0) continue;
                    var od = new Odeme { Id = ++sira, Tarih = tarih, Tutar = kalan, Tur = tur, Kanal = Kirp(g.Kanal, 80), BelgeNo = Kirp(g.BelgeNo, 60), KarsiKod = Kirp(g.KarsiKod, 40), Aciklama = Kirp(g.Aciklama, 300), Giren = kisi, Zaman = DateTime.Now };
                    k.Odemeler.Add(od); n++; top += kalan;
                    Gunluk(d, kisi, tur == "Mahsup" ? "Mahsup Kaydı (Toplu)" : "Ödeme Kaydı (Toplu)", k, $"{TarihYaz(od.Tarih)} · {Para(od.Tutar)} · {tur}" + (od.Kanal != "" ? " · " + od.Kanal : "") + (od.BelgeNo != "" ? " · Belge " + od.BelgeNo : "") + (od.Aciklama != "" ? " · " + od.Aciklama : ""));
                }
                if (n == 0) return "Seçili satırlarda kalan borç yok.";
                Yaz(); mesaj = $"{n} kayda toplam {Para(top)} {(tur == "Mahsup" ? "mahsup" : "ödeme")} girildi.";
            }
            return null;
        }

        // ---------- Nakit Akış'a öneri ----------
        /// <summary>Açık GERÇEK borçları (aylık tahakkuk + yapılandırma taksiti) Nakit Akış Planlama › Planlı Ödemeler'e önerir; orada onaylanınca rapora geçer (kural değişmez).
        /// Örnek kayıt önerilmez. Vadesi geçmiş borç bugünün tarihiyle önerilir. Nakit Akış'ta tanımlı olmayan şirket için Ayarlar › Şirketler'deki ödeyen şirket kullanılır; o da yoksa satır atlanır.</summary>
        public static string NakitOneri(string kisi, out string mesaj, bool sessiz = false)
        {
            mesaj = null; var sec = new List<Kayit>(); var planlar = new List<AktarIstek>(); var tanimsiz = new List<string>(); string bugun = DateTime.Today.ToString("yyyy-MM-dd");
            lock (Kilit)
            {
                var d = Yukle();
                foreach (var k in d.Kayitlar.Where(k => k.Tip == "cari" && !k.Ornek && !k.NakitAkis && KalanOf(k) > 0))
                {
                    string vade = TakvimVade(d, k); if (vade == "") continue;
                    string odeyen = NakitteTanimli(k.Sirket) ? null : OdeyenOf(d, k.Sirket);
                    if (!NakitteTanimli(k.Sirket) && odeyen == null) { tanimsiz.Add(k.Sirket); continue; }
                    k.NakitAkis = true; k.NakitVade = string.CompareOrdinal(vade, bugun) < 0 ? bugun : vade; if (odeyen != null) k.NakitSirket = odeyen; sec.Add(k);
                }
                foreach (var p in d.Yapilandirmalar)
                {
                    var acik = d.Kayitlar.Where(x => x.Tip == "yap" && x.YapId == p.Id && !x.Ornek && !x.NakitAkis && KalanOf(x) > 0).Select(x => x.Id).ToList(); if (acik.Count == 0) continue;
                    string odeyen = !string.IsNullOrEmpty(p.NakitSirket) ? p.NakitSirket : NakitteTanimli(p.Sirket) ? p.Sirket : OdeyenOf(d, p.Sirket);
                    if (odeyen == null) { tanimsiz.Add(p.Sirket); continue; }
                    // önceden gönderilmiş taksitler işaretli kalır (NakitAktar yalnız seçilenleri değiştirir)
                    planlar.Add(new AktarIstek { Id = p.Id, Aktar = true, Sirket = odeyen == p.Sirket ? null : odeyen, Taksitler = acik });
                }
                if (sec.Count > 0) Yaz();
            }
            int yaz = 0, taksit = 0;
            if (sec.Count > 0) { var (y, _, t2) = NakitSenkronKayit(sec, kisi); yaz = y; tanimsiz.AddRange(t2); }
            foreach (var p in planlar) { if (NakitAktar(p, kisi, out _) == null) taksit += p.Taksitler.Count; }
            tanimsiz = tanimsiz.Distinct().ToList();
            if (yaz > 0)
                lock (Kilit) { var d = Yukle(); Gunluk(d, kisi, "Nakit Akışa Öneri", null, $"{yaz} açık tahakkuk Planlı Ödemeler'e önerildi (onay bekliyor): " + string.Join(" ; ", sec.Take(12).Select(k => $"{k.Sirket} {k.Yukumluluk} {k.Donem}")) + (sec.Count > 12 ? " …" : "")); Yaz(); }
            if (yaz == 0 && taksit == 0) { if (sessiz) return null; mesaj = "Önerilecek yeni satır yok." + (tanimsiz.Count > 0 ? $" Ödeyen şirketi tanımlı olmayan: {string.Join(", ", tanimsiz)} (Ayarlar › Şirketler)." : ""); return null; }
            mesaj = $"{yaz} tahakkuk ve {taksit} taksit Nakit Akış Planlama › Planlı Ödemeler'e önerildi; orada onaylanınca rapora geçer." + (tanimsiz.Count > 0 ? $" Ödeyen şirketi tanımlı olmayan: {string.Join(", ", tanimsiz)} (Ayarlar › Şirketler)." : "");
            return null;
        }
        /// <summary>Otomatik öneri açıksa (Ayarlar › Şirketler) her kayıt işleminden sonra sessizce çalışır.</summary>
        public static void NakitOtomatikCalis(string kisi)
        {
            bool acik; lock (Kilit) acik = Yukle().NakitOtomatik;
            if (acik) { try { NakitOneri(kisi, out _, true); } catch (Exception ex) { Console.WriteLine($"[Vergi Raporu] Nakit Akış otomatik önerisi çalışmadı: {ex.Message}"); } }
        }

        // ---------- Nakit Akış eşitlemesi + tahmini yükümlülükler ----------
        /// <summary>Nakit Akış'a gönderilmiş satırları kaynakla eşitler (her kayıt işleminden sonra): kalan borç ya da vade değiştiyse Planlı Ödemeler satırı güncellenir, borç kapandıysa ödenmemiş satır kaldırılır
        /// (KrediTaksitiYaz anahtarla günceller; aynı kayıt ikinci kez satır açmaz, ÖDENDİ satıra dokunmaz). Tahakkuku girilen takvim satırının TAHMİNİ satırı kaldırılır (kesin ile tahmini çift sayılmaz).</summary>
        public static void NakitEsitle(string kisi)
        {
            List<Kayit> l; List<(Yapilandirma, List<Kayit>)> pl; List<NakitTahmin> tahmin; var kalkan = new List<NakitTahmin>(); string bugun = DateTime.Today.ToString("yyyy-MM-dd");
            lock (Kilit)
            {
                var d = Yukle(); l = d.Kayitlar.Where(k => k.Tip != "yap" && k.NakitAkis).ToList();
                foreach (var k in l) if (!string.IsNullOrEmpty(k.Vade) && k.Vade != k.NakitVade && string.CompareOrdinal(k.Vade, bugun) >= 0) k.NakitVade = k.Vade;   // kesin vade ileri bir tarihe değiştiyse plan tarihi de değişir
                pl = d.Yapilandirmalar.Where(p => p.NakitAkisaAktar).Select(p => (p, d.Kayitlar.Where(x => x.Tip == "yap" && x.YapId == p.Id).ToList())).ToList();
                foreach (var t in d.NakitTahminler.ToList())
                    if (d.Kayitlar.Any(k => k.Tip == "cari" && !k.Elle && k.Sirket == t.Sirket && k.Yil == t.Yil && k.Ay == t.Ay && k.Yukumluluk == t.Yukumluluk && k.Tahakkuk != null)) { kalkan.Add(t); d.NakitTahminler.Remove(t); }
                tahmin = d.NakitTahminler.ToList(); if (kalkan.Count > 0) { Gunluk(d, kisi, "Nakit Akış Tahmini Kaldırma", null, "Tahakkuku girilen yükümlülüklerin tahmini satırı kaldırıldı: " + string.Join(" ; ", kalkan.Take(10).Select(t => $"{t.Sirket} {t.Yukumluluk} {t.Donem}"))); Yaz(); }
            }
            try
            {
                if (l.Count > 0) NakitSenkronKayit(l, kisi);
                foreach (var (p, t) in pl) NakitSenkron(p, t, kisi);
                foreach (var t in kalkan) { var m = NakitAkisOrnek.KrediSatiri(t.Anahtar); if (m != null && m.U_Durum != "ÖDENDİ") NakitAkisOrnek.KrediTaksitiKaldir(t.Anahtar, kisi); }
                foreach (var t in tahmin) TahminYaz(t, kisi);
            }
            catch (Exception ex) { Console.WriteLine($"[Vergi Raporu] Nakit Akış eşitlemesi çalışmadı: {ex.Message}"); }
        }
        public class TahminSatir { public string Sirket { get; set; } public string Yukumluluk { get; set; } public string Kurum { get; set; } public string Donem { get; set; } public int Yil { get; set; } public int Ay { get; set; } public string Vade { get; set; } public decimal Tutar { get; set; } public string Dayanak { get; set; } }
        public class NakitTahmin : TahminSatir { public int Id { get; set; } public string Anahtar { get; set; } public string Odeyen { get; set; } public string Gonderen { get; set; } public DateTime Zaman { get; set; } }
        public class TahminAktarIstek { public List<TahminSatir> Satirlar { get; set; } public bool Aktar { get; set; } }
        static bool TahminYaz(NakitTahmin t, string kisi)
        {
            if (t.Tutar <= 0 || !DateTime.TryParseExact(t.Vade, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var vade) || !NakitteTanimli(t.Odeyen)) return false;
            var (m, _) = NakitAkisOrnek.KrediTaksitiYaz(CekAkibetOrnek.DbName(t.Odeyen), t.Anahtar, t.Kurum == "SGK" ? "SGK" : t.Kurum == "Belediye" ? "Belediye" : "Vergi Dairesi (GİB)", $"TAHMİNİ · {t.Yukumluluk} · {t.Donem}", $"TAHMİN · {t.Yukumluluk} · {t.Donem}", Math.Round(t.Tutar, 2), vade, $"Vergi ve SGK Raporu · tahmini yükümlülük ({t.Dayanak}){(t.Odeyen == t.Sirket ? "" : $" · {t.Sirket} adına")}; tahakkuk girilince kesin satırla değişir", kisi);
            if (m != null) { m.U_BagliBelgeTipi = "Vergi / SGK Tahmini"; m.U_AliciHesapAdi = $"TAHMİNİ · {t.Yukumluluk} · {t.Donem}"; }
            return m != null;
        }
        /// <summary>Tahakkuku henüz girilmemiş yükümlülüklerin TAHMİNİ tutarlarını Nakit Akış'a ayrı satır türüyle ("Vergi / SGK Tahmini") gönderir ya da geri alır. Aynı takvim satırı ikinci kez gönderilirse tutarı / vadesi güncellenir.</summary>
        public static string NakitTahminAktar(TahminAktarIstek g, string kisi, out string mesaj)
        {
            mesaj = null; var gelen = (g?.Satirlar ?? new List<TahminSatir>()).Where(x => x != null && !string.IsNullOrWhiteSpace(x.Sirket) && !string.IsNullOrWhiteSpace(x.Yukumluluk)).ToList();
            var yaz = new List<NakitTahmin>(); var kaldir = new List<NakitTahmin>(); var tanimsiz = new List<string>();
            lock (Kilit)
            {
                var d = Yukle();
                if (!g.Aktar) { kaldir = gelen.Count == 0 ? d.NakitTahminler.ToList() : d.NakitTahminler.Where(t => gelen.Any(x => x.Sirket == t.Sirket && x.Yil == t.Yil && x.Ay == t.Ay && x.Yukumluluk == t.Yukumluluk)).ToList(); foreach (var t in kaldir) d.NakitTahminler.Remove(t); }
                else
                    foreach (var x in gelen)
                    {
                        if (x.Tutar <= 0 || !TarihMi(x.Vade, out var vade) || vade == "") continue;
                        if (d.Kayitlar.Any(k => k.Tip == "cari" && !k.Elle && k.Sirket == x.Sirket && k.Yil == x.Yil && k.Ay == x.Ay && k.Yukumluluk == x.Yukumluluk && k.Tahakkuk != null)) continue;   // tahakkuku var: kesin satır gider, tahmin gitmez
                        string odeyen = NakitteTanimli(x.Sirket) ? x.Sirket : OdeyenOf(d, x.Sirket); if (odeyen == null) { tanimsiz.Add(x.Sirket); continue; }
                        var t = d.NakitTahminler.FirstOrDefault(y => y.Sirket == x.Sirket && y.Yil == x.Yil && y.Ay == x.Ay && y.Yukumluluk == x.Yukumluluk);
                        if (t == null) { int id = d.NakitTahminler.Count == 0 ? 1 : d.NakitTahminler.Max(y => y.Id) + 1; t = new NakitTahmin { Id = id, Anahtar = $"VRG-T{id:0000}|001", Sirket = Kirp(x.Sirket, 60), Yukumluluk = Kirp(x.Yukumluluk, 80), Yil = x.Yil, Ay = x.Ay, Gonderen = kisi, Zaman = DateTime.Now }; d.NakitTahminler.Add(t); }
                        t.Kurum = Kirp(x.Kurum, 40); t.Donem = Kirp(x.Donem, 60); t.Vade = vade; t.Tutar = Math.Round(x.Tutar, 2); t.Dayanak = Kirp(x.Dayanak, 80); t.Odeyen = odeyen; yaz.Add(t);
                    }
                Yaz();
            }
            int n = 0; foreach (var t in yaz) if (TahminYaz(t, kisi)) n++;
            int kal = 0; foreach (var t in kaldir) { var m = NakitAkisOrnek.KrediSatiri(t.Anahtar); if (m != null && m.U_Durum != "ÖDENDİ" && NakitAkisOrnek.KrediTaksitiKaldir(t.Anahtar, kisi) != null) kal++; }
            lock (Kilit) { var d = Yukle(); Gunluk(d, kisi, g.Aktar ? "Nakit Akışa Tahmin Gönderme" : "Nakit Akıştan Tahmin Geri Alma", null, g.Aktar ? $"{n} tahmini yükümlülük Planlı Ödemeler'e \"Vergi / SGK Tahmini\" olarak yazıldı (onay bekliyor); tahakkuk girilince kesin satırla değişir." : $"{kal} tahmini satır Nakit Akış'tan kaldırıldı."); Yaz(); }
            tanimsiz = tanimsiz.Distinct().ToList();
            mesaj = g.Aktar ? $"{n} tahmini yükümlülük Nakit Akış Planlama › Planlı Ödemeler'e \"Vergi / SGK Tahmini\" türüyle gönderildi; tahakkuk girilince kesin satırla değişir." + (tanimsiz.Count > 0 ? $" Ödeyen şirketi tanımlı olmayan: {string.Join(", ", tanimsiz)} (Ayarlar › Şirketler)." : "") : $"{kal} tahmini satır Nakit Akış'tan geri alındı.";
            return null;
        }
        /// <summary>Açılış: gönderilmiş tahmini satırları yeniden yazar (Nakit Akış bellek içidir).</summary>
        public static void AcilisSenkronTahmin() { List<NakitTahmin> l; lock (Kilit) l = Yukle().NakitTahminler.ToList(); foreach (var t in l) { try { TahminYaz(t, t.Gonderen ?? "sistem"); } catch { /* açılışta yazılamayan satır ilk eşitlemede yeniden denenir */ } } }

        public static object PaketYonetim(string kisi)
        {
            lock (Kilit)
            {
                var d = Yukle();
                return new { rol = RolOf(d, kisi), roller = Roller, yetkiTanimli = d.Yetkiler.Count > 0, yetkiler = d.Yetkiler.ToList(), kilitler = d.Kilitler.OrderBy(x => x.Yil).ThenBy(x => x.Ay).ToList(), sirketAyar = d.SirketAyarlari.ToList(), tumSirketler = Sirketler, oranlar = d.Oranlar.OrderBy(x => x.Baslangic).ToList(), nakitOtomatik = d.NakitOtomatik, nakitTahminler = d.NakitTahminler.ToList() };
            }
        }
    }
}
