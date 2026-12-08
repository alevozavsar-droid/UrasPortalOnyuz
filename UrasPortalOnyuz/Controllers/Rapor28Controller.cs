using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System;
using System.Collections.Generic;
using System.Linq;
using WebApplication3.Data;
using WebApplication3.Models;

namespace WebApplication3.Controllers
{
    /// <summary>Mizan — örnek hesap planı ve tutarlarla.</summary>
    [Authorize]
    [Route("[controller]")]
    public class Rapor28Controller : Controller
    {
        [HttpGet(""), HttpGet("Index"), HttpGet("IndexIslemTipiHaric")]
        public IActionResult Index(DateTime? startDate, DateTime? endDate, [FromQuery] List<string> aktarimTipi, [FromQuery] List<string> hesapKodlari, [FromQuery] List<string> anaHesap,
            bool kebirMizan = false, bool includeZeroBalance = false, string bakiyeTipi = "TRY", string mizanHesaplamaTuru = "SAP")
        {
            string db = Request.Query["db"].ToString(); if (string.IsNullOrEmpty(db)) db = Request.Cookies["SelectedDatabase"] ?? "DefaultConnection";
            var bas = startDate ?? new DateTime(2020, 1, 1); var bit = endDate ?? DateTime.Today;   // 7 Ara 2026 (kullanıcı): başlangıç kendiliğinden 01.01.2020, bitiş bugün; ikisi de değiştirilebilir
            // 8 Ara 2026 (kullanıcı: "Finansal Mizan Raporu otomatik açık gelsin; özel bir seçim yapılmak istenirse manuel olarak düzeltilip Raporla diyelim — 0'lı bakiyeler gizli, işlem tipi R ve Y seçili"):
            // sayfa ilk açılışta (calistir yok) varsayılan seçimlerle kendiliğinden çalışır; Raporla ile gelen istekte seçimler olduğu gibi uygulanır (işlem tipi hiç seçilmediyse süzülmez).
            bool haric = Request.Path.Value.EndsWith("IndexIslemTipiHaric", StringComparison.OrdinalIgnoreCase), ilk = Request.Query["calistir"] != "1";
            if (ilk && !haric && (aktarimTipi == null || aktarimTipi.Count == 0)) aktarimTipi = new List<string> { "R", "Y" };
            ViewBag.CurrentDbDisplay = OrnekVeri.SirketAdi(db);
            ViewBag.StartDate = bas.ToString("yyyy-MM-dd"); ViewBag.EndDate = bit.ToString("yyyy-MM-dd");
            ViewBag.SelectedAktarimTipi = aktarimTipi ?? new List<string>(); ViewBag.SelectedHesapKodlari = hesapKodlari ?? new List<string>(); ViewBag.SelectedAnaHesap = anaHesap;
            ViewBag.KebirMizan = kebirMizan; ViewBag.IncludeZeroBalance = includeZeroBalance; ViewBag.BakiyeTipi = bakiyeTipi; ViewBag.IslemTipiHaric = Request.Path.Value.EndsWith("IndexIslemTipiHaric", StringComparison.OrdinalIgnoreCase); ViewBag.MizanHesaplamaTuru = mizanHesaplamaTuru;
            ViewBag.AktarimTipiList = new List<string> { "R", "X", "Y" };
            ViewBag.HesapListWithLevels = OrnekVeri.HesapPlani.ToDictionary(h => h.HesapKodu, h => h.Level);
            ViewBag.HesapList = OrnekVeri.HesapPlani.Where(h => h.Postable == "Y").ToList();
            ViewBag.MainHesapList = OrnekVeri.HesapPlani.Where(h => h.Level < 6).ToList();

            var model = OrnekVeri.Mizan();
            if (!haric) MizanIslem.IslemTipiSuz(model, aktarimTipi);   // işlem tipi süzgeci: tutarlar seçilen işlem tiplerindeki fiş satırlarından toplanır
            if (!includeZeroBalance)   // 0 bakiyeler gizli: bakiyesi sıfır olan hesap, altında bakiyeli hesap yoksa listelenmez
            {
                var dolu = model.HesapHareketleri.Where(h => h.ToplamBorc != h.ToplamAlacak).Select(h => h.HesapKodu).ToList();
                model.HesapHareketleri = model.HesapHareketleri.Where(h => h.ToplamBorc != h.ToplamAlacak || dolu.Any(k => k.Length > h.HesapKodu.Length && k.StartsWith(h.HesapKodu))).ToList();
                if (model.DovizliHesapHareketleri != null) model.DovizliHesapHareketleri = model.DovizliHesapHareketleri.Where(h => h.TLBorc != h.TLAlacak || h.DovizBorc != h.DovizAlacak).ToList();
            }
            if (kebirMizan) model.HesapHareketleri = model.HesapHareketleri.Where(h => h.DistinctBy <= 2).ToList();
            if (hesapKodlari != null && hesapKodlari.Count > 0) model.HesapHareketleri = model.HesapHareketleri.Where(h => hesapKodlari.Any(k => h.HesapKodu.StartsWith(k))).ToList();
            if (anaHesap != null && anaHesap.Count > 0) model.HesapHareketleri = model.HesapHareketleri.Where(h => anaHesap.Any(a => h.HesapKodu.StartsWith(a))).ToList();
            return View("Index", model);
        }

        [HttpGet("downloadexcel")] public IActionResult DownloadExcel() => Content("Ön yüz örneğinde Excel üretimi yok.");
        /// <summary>Muavin: 7 Ara 2026'dan beri ekran /MizanIslem/Muavin ucunu kullanır (Data/MizanIslem.cs); bu uç aynı satırları eski alan adlarıyla verir.</summary>
        [HttpGet("GetMuavinDetay")] public IActionResult GetMuavinDetay(string hesapKodu) => Json(new { success = true, data = MizanIslem.Satirlar(MizanIslem.Ac(), hesapKodu).Select(x => new { tarih = x.Tarih, yevmiyeNo = x.YevNo, islemTuru = x.Tur, muhatapHesap = x.Ref, aciklama = x.Aciklama, aktarimTipi = x.IslemTipi, dovizCinsi = x.Pb, tlBorc = x.Borc, tlAlacak = x.Alacak, dovizBorc = x.BorcD, dovizAlacak = x.AlacakD }) });
        [HttpGet("GetKiyaslamaRaporu")] public IActionResult GetKiyaslamaRaporu() => Json(new { success = false, message = "Ön yüz örneğinde şirketler arası kıyas yok." });
    }
}
