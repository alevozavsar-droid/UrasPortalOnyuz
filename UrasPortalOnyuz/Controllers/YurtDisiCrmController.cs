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
    //   · Tahsilat özeti (Vadesi Geçmiş · Ay Sonuna Kadar · Açık Toplam · Toplam Bakiye): ekran /Tahsilat/KonsolideTakip ucunu okur → Tahsilat raporuyla aynı tutarlar.
    //   · Sipariş / teklif / numune / üretim / sevkiyat: canlı SAP B1 bağlantısı olmadığı için TEMSİLİ kayıtlar (wwwroot/js/yurtdisi-crm-ornek.js); ekranda işaretlidir.
    //   · Ekrandan yapılan termin değişiklikleri: YurtDisiCrmKayit (App_Data/yurtdisi-crm.json).
    [Authorize]
    [Route("YurtDisiCrm")]
    public class YurtDisiCrmController : Controller
    {
        string Kullanici => OrnekVeri.KullaniciAdi(User?.Identity?.Name ?? "");

        [HttpGet(""), HttpGet("Index")]
        public IActionResult Index(string sekme)
        {
            ViewData["Title"] = "Yurt Dışı Satış CRM Yönetim Merkezi";
            ViewBag.Sekme = sekme ?? "ozet";
            return View();
        }

        /// <summary>Cari Master'daki yurtdışı müşteri kartları (faaliyet eşleştirmeleriyle) + kayıtlı termin değişiklikleri + oturumdaki kullanıcı.</summary>
        [HttpGet("Veri")]
        public IActionResult Veri()
        {
            List<object> cariler;
            lock (CariKartOrnek.Kilit)
            {
                cariler = CariKartOrnek.Kartlar.Where(k => k.KartTipi == "Müşteri" && k.Bolge == "Yurtdışı").Select(k => (object)new
                {
                    kod = k.Kod, ad = k.KisaAd, unvan = k.ResmiUnvan, ulke = k.Ulke, sehir = k.Sehir, sinif = k.Sinif, iliski = k.IliskiDurumu, sirket = k.Sirket,
                    yetkili = k.Yetkili, telefon = k.Telefon, eposta = k.Eposta, vade = k.VadeSarti,
                    faaliyetler = (k.Faaliyetler ?? new List<CariFaaliyet>()).Select(f => new { anaGrup = f.AnaGrup, grup = f.Grup, temsilci = f.SatisTemsilcisi, ana = f.AnaFaaliyet, baslangic = f.BaslangicTarihi, durum = f.Durum }).ToList()
                }).ToList();
            }
            return Json(new { kullanici = Kullanici, cariler, terminler = YurtDisiCrmKayit.Terminler() });
        }

        public class TerminIstek
        {
            public string SiparisNo { get; set; }
            public int Parti { get; set; }
            public string Eski { get; set; }
            public string Yeni { get; set; }
            public string Gerekce { get; set; }
        }

        /// <summary>Sevkiyat partisinin çıkış tarihini değiştirir: önceki / yeni tarih, gerekçe, kullanıcı ve saat saklanır.</summary>
        [HttpPost("TerminDegistir")]
        public IActionResult TerminDegistir([FromBody] TerminIstek g)
        {
            if (g == null || string.IsNullOrWhiteSpace(g.SiparisNo) || !DateTime.TryParse(g.Yeni, out var yeni)) return Json(new { ok = false, mesaj = "Sipariş ve yeni çıkış tarihi gerekli." });
            if (string.IsNullOrWhiteSpace(g.Gerekce)) return Json(new { ok = false, mesaj = "Termin değişikliği için gerekçe yazılmalı." });
            var k = YurtDisiCrmKayit.TerminEkle(g.SiparisNo.Trim(), g.Parti, g.Eski, yeni.ToString("yyyy-MM-dd"), g.Gerekce.Trim(), Kullanici);
            return Json(new { ok = true, mesaj = "Çıkış tarihi güncellendi.", kayit = k, terminler = YurtDisiCrmKayit.Terminler() });
        }
    }
}
