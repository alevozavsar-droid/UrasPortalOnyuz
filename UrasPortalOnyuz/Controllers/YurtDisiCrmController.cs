using System;
using System.Collections.Generic;
using System.Linq;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WebApplication3.Data;

namespace WebApplication3.Controllers
{
    // YURT DIŞI SATIŞ CRM YÖNETİM MERKEZİ (/YurtDisiCrm, 4 Ara 2026) — kullanıcının "Uras Holding Yurt Dışı Satış CRM · IT Geliştirme Talebi Rev. 2.0" belgesine göre.
    // 25 sekme tek veri kümesi üzerinde çalışır (wwwroot/js/yurtdisi-crm.js). Kaynaklar:
    //   · Müşteri kimliği ve faaliyet → temsilci eşleştirmesi: Cari Master (Cari Kart v13, CariKartOrnek) — bu uç verir.
    //   · PORTAL SİPARİŞLERİ: Yurtdışı Satış Siparişi ekranının (/Rapor94/Ihracat, SatisSiparisOrnek) kayıtları — ORTAK KAYIT: aynı sipariş takvimde, Açık Siparişler'de,
    //     Sevkiyat'ta görünür; CRM'de değiştirilen çıkış tarihi siparişin yükleme planına yazılır (SatisSiparisOrnek.TerminDegistir) ve iki ekran aynı tarihi gösterir.
    //   · Tahsilat özeti (Vadesi Geçmiş · Ay Sonuna Kadar · Açık Toplam · Toplam Bakiye): ekran /Tahsilat/KonsolideTakip ucunu okur → Tahsilat raporuyla aynı tutarlar.
    //   · Teklif / numune / ziyaret / fırsat ve geçmiş siparişler: canlı SAP B1 bağlantısı olmadığı için TEMSİLİ kayıtlar (wwwroot/js/yurtdisi-crm-ornek.js); ekranda işaretlidir.
    //   · Günlük kayıt girişleri (görev, numune sonucu, teklif durumu, ziyaret, görüşme) ve yetkiler: YurtDisiCrmKayit (App_Data/yurtdisi-crm.json).
    // YETKİ: yazma işlemleri sunucuda denetlenir (YurtDisiCrmKayit.YetkiOf). Satış Temsilcisi rolünde cari ve portal siparişi listesi sunucuda temsilciye göre daraltılır.
    //   Temsili kayıtlar tarayıcıdaki betik dosyasında durduğundan onların görünürlüğü yalnız ekranda uygulanır (gerçek veri kaynağı bağlanınca sunucuya taşınır).
    [Authorize]
    [Route("YurtDisiCrm")]
    public class YurtDisiCrmController : Controller
    {
        string Kod => User?.Identity?.Name ?? "";
        string Kullanici => OrnekVeri.KullaniciAdi(Kod);

        [HttpGet(""), HttpGet("Index")]
        public IActionResult Index(string sekme)
        {
            ViewData["Title"] = "Yurt Dışı Satış CRM Yönetim Merkezi";
            ViewBag.Sekme = sekme ?? "ozet";
            return View();
        }

        /// <summary>Portalın yurtdışı satış siparişleri (talepler hariç): CRM sipariş kaydına dönüştürülecek alanlar; tutarlar ayrıca EUR karşılığıyla.</summary>
        static List<object> PortalSiparisler(string temsilci)
        {
            var kur = FiyatOrnek.Kur; var urunler = FiyatOrnek.Urunler.GroupBy(u => u.Kod).ToDictionary(g => g.Key, g => g.First());
            decimal eurKur = SatisSiparisOrnek.KurBul("EUR");
            decimal Eur(decimal v, string pb) => pb == "EUR" ? v : pb == "USD" ? kur.EurKarsiligi(v) : eurKur > 0 ? Math.Round(v / eurKur, 2) : 0;
            lock (SatisSiparisOrnek.Kilit)
            {
                return SatisSiparisOrnek.Liste("Yurtdışı").Where(s => !s.Talep && !string.IsNullOrEmpty(s.No) && (string.IsNullOrEmpty(temsilci) || s.Temsilci == temsilci)).OrderBy(s => s.Id).Select(s => (object)new
                {
                    no = s.No, talepNo = s.TalepNo ?? "", tarih = (s.SiparisTarihi ?? s.Tarih).ToString("yyyy-MM-dd"), cariKodu = s.CariKodu, cari = s.Cari, ulke = s.Ulke, temsilci = s.Temsilci ?? "",
                    pb = s.ParaBirimi, tutar = s.Tutar, tutarEur = Eur(s.Tutar, s.ParaBirimi), maliyetEur = s.Kalemler.Sum(k => urunler.TryGetValue(k.UrunKod ?? "", out var u) ? kur.EurKarsiligi(u.Maliyet * k.Miktar) : 0m),
                    durum = s.Durum, acik = s.Acik, yukleme = s.YuklemeTarihi?.ToString("yyyy-MM-dd"), ilkYukleme = (s.IlkYuklemeTarihi ?? s.YuklemeTarihi)?.ToString("yyyy-MM-dd"), yuklemeSaati = s.YuklemeSaati ?? "", yuklemeYeri = s.YuklemeYeri ?? "",
                    yuklendi = s.Asama >= 4 ? (s.YuklendiTarihi ?? s.YuklemeTarihi)?.ToString("yyyy-MM-dd") : null, faturaNo = s.FaturaNo ?? "", faturaTarihi = s.FaturaTarihi?.ToString("yyyy-MM-dd"),
                    teklifNo = s.TeklifNo ?? "", musteriSiparisNo = s.MusteriSiparisNo ?? "", odeme = s.OdemeSekli ?? "", teslim = s.TeslimSekli ?? "", gonderici = s.Gonderici ?? "", faturaKesen = s.FaturaKesen ?? "", marka = SatisSiparisOrnek.MarkaBul(s.Marka).Ad,
                    nakliye = s.Nakliye ?? "", nakliyeFirmasi = s.NakliyeFirmasi ?? "", cikisBelgesi = s.Belgeler.FirstOrDefault(b => b.Tur == "Packing List")?.No ?? "",
                    sonHareket = (s.Hareketler.Count > 0 ? s.Hareketler.Max(h => h.Zaman) : s.Tarih).ToString("yyyy-MM-dd"),
                    kalemler = s.Kalemler.Select(k => { urunler.TryGetValue(k.UrunKod ?? "", out var u); return new { kod = k.UrunKod, ad = k.Urun, anaGrup = u?.AnaGrup ?? "", grup = u?.Grup ?? "", sinif = u?.UrunSinifi ?? "", urunGrup = u?.UrunGrubu ?? "", seri = u?.Seri ?? "", birim = k.Birim ?? "kg", miktar = k.Miktar, fiyat = k.BirimFiyat, tutar = k.Tutar, tutarEur = Eur(k.Tutar, s.ParaBirimi) }; }).ToList(),
                    terminler = s.TerminGecmisi.Select(t => new { eski = t.Eski, yeni = t.Yeni, gerekce = t.Gerekce, kullanici = t.Kullanici, zaman = t.Zaman }).ToList(),
                    hareketler = s.Hareketler.OrderByDescending(h => h.Zaman).Select(h => new { zaman = h.Zaman.ToString("yyyy-MM-dd HH:mm"), kullanici = h.Kullanici, islem = h.Islem, aciklama = h.Aciklama }).ToList()
                }).ToList();
            }
        }

        static object YetkiJson(YurtDisiCrmKayit.YetkiBilgi y) => new { rol = y.Rol, temsilci = y.Temsilci, finans = y.Finans, tanimli = y.Tanimli, termin = y.Termin, gorev = y.Gorev, satis = y.Satis, numune = y.Numune, yonet = y.Yonet };
        object YonetimJson() => new
        {
            yetkiler = YurtDisiCrmKayit.Yetkiler().Select(x => new { kod = x.Kod, rol = x.Rol, temsilci = x.Temsilci, finans = x.Finans }).ToList(),
            kullanicilar = OrnekVeri.Kullanicilar.Select(k => new { kod = k.Kod, ad = k.Ad, portalYetki = k.Yetki }).ToList(),
            roller = YurtDisiCrmKayit.Roller, gunluk = YurtDisiCrmKayit.Gunluk().Select(g => new { zaman = g.Zaman, kullanici = g.Kullanici, islem = g.Islem, aciklama = g.Aciklama }).ToList()
        };
        static List<object> IslemJson() => YurtDisiCrmKayit.Islemler().Select(i => (object)new { id = i.Id, tur = i.Tur, no = i.No, veri = i.Veri, kullanici = i.Kullanici, kullaniciKod = i.KullaniciKod, zaman = i.Zaman }).ToList();

        /// <summary>Cari Master'daki yurtdışı müşteri kartları (faaliyet eşleştirmeleriyle) + portal siparişleri + kayıtlı termin değişiklikleri ve kullanıcı kayıtları + oturumdaki kullanıcının yetkisi.</summary>
        [HttpGet("Veri")]
        public IActionResult Veri()
        {
            var y = YurtDisiCrmKayit.YetkiOf(Kod);
            List<object> cariler;
            lock (CariKartOrnek.Kilit)
            {
                cariler = CariKartOrnek.Kartlar.Where(k => k.KartTipi == "Müşteri" && k.Bolge == "Yurtdışı" && (y.Temsilci == "" || (k.Faaliyetler ?? new List<CariFaaliyet>()).Any(f => f.SatisTemsilcisi == y.Temsilci))).Select(k => (object)new
                {
                    kod = k.Kod, ad = k.KisaAd, unvan = k.ResmiUnvan, ulke = k.Ulke, sehir = k.Sehir, sinif = k.Sinif, iliski = k.IliskiDurumu, sirket = k.Sirket,
                    yetkili = k.Yetkili, telefon = k.Telefon, eposta = k.Eposta, vade = k.VadeSarti,
                    faaliyetler = (k.Faaliyetler ?? new List<CariFaaliyet>()).Select(f => new { anaGrup = f.AnaGrup, grup = f.Grup, temsilci = f.SatisTemsilcisi, ana = f.AnaFaaliyet, baslangic = f.BaslangicTarihi, durum = f.Durum }).ToList()
                }).ToList();
            }
            return Json(new { kullanici = Kullanici, kullaniciKod = Kod, cariler, terminler = YurtDisiCrmKayit.Terminler(), portal = PortalSiparisler(y.Temsilci), islemler = IslemJson(), yetki = YetkiJson(y), yonetim = y.Yonet ? YonetimJson() : null });
        }

        public class TerminIstek
        {
            public string SiparisNo { get; set; }
            public int Parti { get; set; }
            public string Eski { get; set; }
            public string Yeni { get; set; }
            public string Gerekce { get; set; }
        }

        /// <summary>Sevkiyat partisinin çıkış tarihini değiştirir: önceki / yeni tarih, gerekçe, kullanıcı ve saat saklanır. Portal siparişinde siparişin kendi yükleme planı değişir.</summary>
        [HttpPost("TerminDegistir")]
        public IActionResult TerminDegistir([FromBody] TerminIstek g)
        {
            var y = YurtDisiCrmKayit.YetkiOf(Kod); var hata = YurtDisiCrmKayit.YetkiHata(y, "termin");
            if (hata != null) return Json(new { ok = false, mesaj = hata + " Çıkış tarihini Yönetim ve Operasyon (üretim · kalite · depo · lojistik) rolleri değiştirebilir." });
            if (g == null || string.IsNullOrWhiteSpace(g.SiparisNo) || !DateTime.TryParse(g.Yeni, out var yeni)) return Json(new { ok = false, mesaj = "Sipariş ve yeni çıkış tarihi gerekli." });
            if (string.IsNullOrWhiteSpace(g.Gerekce)) return Json(new { ok = false, mesaj = "Termin değişikliği için gerekçe yazılmalı." });
            var ps = SatisSiparisOrnek.Bul(g.SiparisNo.Trim());
            if (ps != null && ps.Bolge == "Yurtdışı")
            {
                var (ok, msj, _) = SatisSiparisOrnek.TerminDegistir(ps.No, yeni, g.Gerekce, Kullanici);
                return Json(new { ok, mesaj = ok ? msj + " Sipariş ekranındaki yükleme planı aynı kayıttır." : msj, terminler = YurtDisiCrmKayit.Terminler(), portal = PortalSiparisler(y.Temsilci) });
            }
            var k = YurtDisiCrmKayit.TerminEkle(g.SiparisNo.Trim(), g.Parti, g.Eski, yeni.ToString("yyyy-MM-dd"), g.Gerekce.Trim(), Kullanici);
            return Json(new { ok = true, mesaj = "Çıkış tarihi güncellendi.", kayit = k, terminler = YurtDisiCrmKayit.Terminler(), portal = PortalSiparisler(y.Temsilci) });
        }

        public class IslemIstek { public string Tur { get; set; } public string No { get; set; } public Dictionary<string, string> Veri { get; set; } }
        /// <summary>Günlük kayıt girişi: görev açma / kapama / yeniden açma, numune sonucu, teklif durumu, ziyaret, görüşme notu.</summary>
        [HttpPost("Islem")]
        public IActionResult Islem([FromBody] IslemIstek g)
        {
            var (ok, mesaj, kayit) = YurtDisiCrmKayit.IslemEkle(g?.Tur, g?.No, g?.Veri, Kullanici, Kod);
            return Json(new { ok, mesaj, no = kayit?.No, islemler = IslemJson() });
        }
        public class IslemSilIstek { public int Id { get; set; } }
        [HttpPost("IslemSil")]
        public IActionResult IslemSil([FromBody] IslemSilIstek g)
        {
            var (ok, mesaj) = YurtDisiCrmKayit.IslemSil(g?.Id ?? 0, Kod);
            return Json(new { ok, mesaj, islemler = IslemJson() });
        }

        public class YetkiIstek { public List<YurtDisiCrmKayit.Yetki> Yetkiler { get; set; } }
        /// <summary>Yetki tanımları: yalnız Yönetim rolü kaydeder.</summary>
        [HttpPost("YetkiKaydet")]
        public IActionResult YetkiKaydet([FromBody] YetkiIstek g)
        {
            var hata = YurtDisiCrmKayit.YetkiHata(YurtDisiCrmKayit.YetkiOf(Kod), "yonet") ?? YurtDisiCrmKayit.YetkiKaydet(g?.Yetkiler, Kod, Kullanici);
            if (hata != null) return Json(new { ok = false, mesaj = hata });
            var y = YurtDisiCrmKayit.YetkiOf(Kod);
            return Json(new { ok = true, mesaj = "Yetkiler kaydedildi.", yetki = YetkiJson(y), yonetim = YonetimJson() });
        }
    }
}
