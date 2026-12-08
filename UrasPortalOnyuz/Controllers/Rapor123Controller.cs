using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using FinansRaporlama.Controllers;
using WebApplication3.Data;

namespace WebApplication3.Controllers
{
    /// <summary>
    /// KONSOLİDE FİNANSAL TAKİP PANELİ (Rapor123) — Nakit Akış Planlama tasarım dilinde modern ekran (Views/Rapor123/Index.cshtml + wwwroot/js/takip-paneli.js; veri /Rapor123/Veri).
    /// KASA / BANKA hareketleri Data/NakitAkisOrnek.cs ödemelerinden, ÇEK hareketleri Data/CekAkibetOrnek.cs kayıtlarından (plan ↔ ibraz kontrolü), Finekra sekmesi bankadan otomatik akan
    /// hareketler (Data/FinekraOrnek.cs): onay + cari / hesap seçimi → muhasebe fişi; her hareket Nakit Akış Planlama ile eşlenir, nakit akışta olmayan çıkış "Nakit Akışa Gönder" ile satır olur.
    /// Eski (ana projedeki) görünüm /Rapor123/Eski. Üretilmiş sürüm Uretilen/Controllers/Rapor123Controller.cs içinde #if ile kapalı (R123_* model sınıfları orada).
    /// </summary>
    [Authorize]
    [Route("[controller]")]
    public class Rapor123Controller : Controller
    {
        static readonly CultureInfo Tr = CultureInfo.GetCultureInfo("tr-TR");
        string Kullanici => OrnekVeri.KullaniciAdi(User?.Identity?.Name ?? "");
        static int Seed(string s) => s.Aggregate(31, (a, ch) => unchecked(a * 31 + ch));

        /// <summary>Modern ekran. ?sirket=URASKIMYA&bas=&bit=&sekme=finekra|banka|kasa|cek|eslesme|bakiye|gunluk — eski bağlantılar (hesapTipi=CEK, tab=FINEKRA, dbFilter) sekmeye çevrilir.</summary>
        [HttpGet(""), HttpGet("Index")]
        public IActionResult Index(string sirket, string bas, string bit, string sekme, string hesapTipi, string tab, string dbFilter, DateTime? startDate, DateTime? endDate)
        {
            ViewData["Title"] = "Konsolide Finansal Takip Paneli";
            ViewBag.Sirketler = CekAkibetOrnek.Sirketler.Select(s => new KeyValuePair<string, string>(s.DbName, s.Ad)).ToList();
            string db = sirket; if (string.IsNullOrEmpty(db) && !string.IsNullOrEmpty(dbFilter) && dbFilter != "TUMU") db = CekAkibetOrnek.Sirketler.FirstOrDefault(s => s.DbKey == dbFilter || s.DbName == dbFilter).DbName;
            ViewBag.VarsayilanSirket = CekAkibetOrnek.Sirketler.Any(s => s.DbName == db) ? db : "";
            ViewBag.Bas = (startDate ?? (DateTime.TryParse(bas, CultureInfo.InvariantCulture, DateTimeStyles.None, out var b1) ? b1 : DateTime.Today.AddDays(-30))).ToString("yyyy-MM-dd");
            ViewBag.Bit = (endDate ?? (DateTime.TryParse(bit, CultureInfo.InvariantCulture, DateTimeStyles.None, out var b2) ? b2 : DateTime.Today)).ToString("yyyy-MM-dd");
            string sk = sekme;
            if (string.IsNullOrEmpty(sk)) { string ht = (hesapTipi ?? "").ToUpperInvariant(), tb = (tab ?? "").ToUpperInvariant(); sk = tb == "FINEKRA" ? "finekra" : tb == "VIRMAN" ? "eslesme" : ht == "BANKA" ? "banka" : ht == "CEK" || ht == "ÇEK" ? "cek" : ht == "KASA" ? "kasa" : "tumu"; }   // varsayılan: Tümü sekmesi (o gün yapılan tüm işlemler; dönem seçilince dönem)
            ViewBag.Sekme = sk;
            OrnekDoldurucu.Hazirla(this);
            return View("Index");
        }

        /// <summary>Ana projedeki eski görünüm (Views/Rapor123/Eski.cshtml) — karşılaştırma için.</summary>
        [HttpGet("Eski")]
        public IActionResult Eski(DateTime? startDate, DateTime? endDate, string hesapTipi = "KASA", string tab = "TUMU", string dbFilter = "TUMU")
        {
            hesapTipi = (hesapTipi ?? "KASA").ToUpperInvariant(); if (hesapTipi == "ÇEK") hesapTipi = "CEK"; tab = (tab ?? "TUMU").ToUpperInvariant();
            var bas = (startDate ?? DateTime.Today.AddDays(-30)).Date; var bit = (endDate ?? DateTime.Today).Date;
            var sirketler = CekAkibetOrnek.Sirketler.Where(s => dbFilter == "TUMU" || string.IsNullOrEmpty(dbFilter) || s.DbKey == dbFilter || s.DbName == dbFilter).ToList();
            var hepsi = Hareketler(sirketler, bas, bit);
            var model = hepsi.Where(h => h.HesapTipi == hesapTipi && (tab == "TUMU" || tab == "FINEKRA" || tab == "VIRMAN" || h.IslemTipi == tab)).OrderByDescending(h => h.KayitTarihi).ThenBy(h => h.Sirket).ThenBy(h => h.IslemNo).ToList();

            ViewBag.HesapTipi = hesapTipi; ViewBag.CurrentTab = tab; ViewBag.CurrentDbFilter = dbFilter ?? "TUMU"; ViewBag.StartDate = bas.ToString("yyyy-MM-dd"); ViewBag.EndDate = bit.ToString("yyyy-MM-dd");
            ViewBag.IsAuthorized = true; ViewBag.FinekraHata = false; ViewBag.SqlError = null; ViewBag.PrintDekontId = null;
            ViewBag.KonsolideSirketler = CekAkibetOrnek.Sirketler.Select(s => new R123_DatabaseConfig { Key = s.DbKey, Display = s.Ad }).ToList();
            ViewBag.KonsolideBakiyeler = hepsi.Where(h => h.HesapTipi == "KASA" || h.HesapTipi == "BANKA" || h.HesapTipi == "CEK").GroupBy(h => new { h.HesapTipi, h.IslemTipi }).Select(g => new R123_KonsolideBakiye { HesapTipi = g.Key.HesapTipi, IslemTipi = g.Key.IslemTipi, ToplamGiris = g.Sum(x => x.Borc), ToplamCikis = g.Sum(x => x.Alacak) }).ToList();
            var cekSatirlari = hepsi.Where(h => h.HesapTipi == "CEK").ToList();
            ViewBag.CekOzet = new R123_CekOzetModel
            {
                GirenAdet = cekSatirlari.Count(h => h.IslemYonu == "Giriş"), GirenTutar = cekSatirlari.Where(h => h.IslemYonu == "Giriş").Sum(h => h.Borc),
                CikanAdet = cekSatirlari.Count(h => h.IslemYonu == "Çıkış"), CikanTutar = cekSatirlari.Where(h => h.IslemYonu == "Çıkış").Sum(h => h.Alacak),
                TedarikciyeAdet = cekSatirlari.Count(h => h.IslemYonu == "Çıkış" && h.IbrazTuru == "Ciro"), TedarikciyeTutar = cekSatirlari.Where(h => h.IslemYonu == "Çıkış" && h.IbrazTuru == "Ciro").Sum(h => h.Alacak),
                BankayaVerilenAdet = cekSatirlari.Count(h => h.IslemYonu == "Çıkış" && h.IbrazTuru == "Bankaya İbraz"), BankayaVerilenTutar = cekSatirlari.Where(h => h.IslemYonu == "Çıkış" && h.IbrazTuru == "Bankaya İbraz").Sum(h => h.Alacak),
                TahsilEdilenAdet = cekSatirlari.Count(h => h.IslemYonu == "Çıkış" && (h.Aciklama ?? "").Contains("Tahsil Edildi")), TahsilEdilenTutar = cekSatirlari.Where(h => h.IslemYonu == "Çıkış" && (h.Aciklama ?? "").Contains("Tahsil Edildi")).Sum(h => h.Alacak)
            };
            var kasaS = hepsi.Where(h => h.HesapTipi == "KASA").ToList(); ViewBag.KasaOzet = new R123_KasaOzetModel { GirenAdet = kasaS.Count(h => h.IslemYonu == "Giriş"), GirenTutar = kasaS.Sum(h => h.Borc), CikanAdet = kasaS.Count(h => h.IslemYonu == "Çıkış"), CikanTutar = kasaS.Sum(h => h.Alacak) };
            var bankaS = hepsi.Where(h => h.HesapTipi == "BANKA").ToList(); ViewBag.BankaOzet = new R123_BankaOzetModel { GirenAdet = bankaS.Count(h => h.IslemYonu == "Giriş"), GirenTutar = bankaS.Sum(h => h.Borc), CikanAdet = bankaS.Count(h => h.IslemYonu == "Çıkış"), CikanTutar = bankaS.Sum(h => h.Alacak) };
            ViewBag.KasaBakiyeleri = sirketler.SelectMany(s => NakitAkisOrnek.Bakiyeler(s.DbName).Where(b => b.BankaKasa == "KASA").Select(b => new R123_KasaBakiyeModel { DbKey = s.DbKey, Sirket = s.Ad, AcctCode = "100.01.001", AcctName = b.Detay, Currency = b.PB, TLBalance = b.TutarTL, CurrencyBalance = b.Tutar })).ToList();
            ViewBag.BankaBakiyeleri = sirketler.SelectMany(s => NakitAkisOrnek.Bakiyeler(s.DbName).Where(b => b.BankaKasa == "BANKA").Select((b, i) => new R123_BankaBakiyeModel { DbKey = s.DbKey, Sirket = s.Ad, AcctCode = "102.01." + (i + 1).ToString("000"), AcctName = b.Detay, Currency = b.PB, SapTLBalance = b.TutarTL, SapCurrencyBalance = b.Tutar, FinekraTLBalance = b.TutarTL + (i == 1 ? 12_500m : 0), FinekraCurrencyBalance = b.Tutar + (i == 1 ? 12_500m : 0) })).ToList();
            ViewBag.EmailList = OrnekVeri.Kullanicilar.Select(k => k.Kod + "@urasholding.com").ToList();
            ViewBag.SapBankAccounts = sirketler.SelectMany(s => NakitAkisOrnek.Bakiyeler(s.DbName).Where(b => b.BankaKasa == "BANKA").Select((b, i) => new R123_BankAccountModel { DbKey = s.DbKey, AcctCode = "102.01." + (i + 1).ToString("000"), AcctName = b.Detay, Currency = b.PB })).ToList();
            ViewBag.AllSapAccounts = ((List<R123_BankAccountModel>)ViewBag.SapBankAccounts).Concat(new[] { new R123_BankAccountModel { DbKey = "DefaultConnection", AcctCode = "770.01.001", AcctName = "Genel Yönetim Giderleri", Currency = "TRY" }, new R123_BankAccountModel { DbKey = "DefaultConnection", AcctCode = "191.01.001", AcctName = "İndirilecek KDV", Currency = "TRY" }, new R123_BankAccountModel { DbKey = "DefaultConnection", AcctCode = "689.01.001", AcctName = "KKEG", Currency = "TRY" } }).ToList();
            ViewBag.AccountsAndBPs = CekOrnek.TedarikciAdlari.Select((t, i) => new R123_AccountBPModel { DbKey = "DefaultConnection", Code = "320." + (i + 1).ToString("000"), Name = t, IsBP = true }).ToList();
            ViewBag.NakitAkisListesi = sirketler.SelectMany(s => NakitAkisOrnek.Odemeler(s.DbName).Where(m => m.U_OdemeYontemi == "Havale / EFT" && (m.U_Durum == "Planlandı" || m.U_Durum == "ÖDENDİ") && m.U_PlanlananTarih >= bas && m.U_PlanlananTarih <= bit).Take(12).Select(m => new R123_NakitAkisViewModel { DbKey = s.DbKey, Sirket = s.Ad, DocEntry = m.DocEntry, PlanlananTarih = m.U_PlanlananTarih, OdenmeTarihi = m.U_OdenmeTarihi, CardCode = "", KurumAdi = m.U_Kurum, BagliBelgeTipi = m.U_BagliBelgeTipi, FaturaSiparisNo = m.U_FaturaSiparisNo, UrunHizmetAciklama = m.U_UrunHizmet, BelgePB = m.U_ParaBirimi, BelgeTutar = m.U_Tutar ?? 0, AnlasilanKur = m.U_Kur ?? 1, OdenenPB = m.U_OdenenTutarPB, TutarTL = m.U_TutarTL ?? 0, VirmanDurumu = m.U_Durum == "ÖDENDİ" ? "TAMAMLANDI" : "BEKLIYOR", VirmanTransId = m.U_Durum == "ÖDENDİ" ? m.DocEntry + 70000 : (int?)null, FinekraEslestiMi = m.U_Durum == "ÖDENDİ", FinekraId = m.U_Durum == "ÖDENDİ" ? "FNK-" + m.DocEntry : null, FinekraIslemTarihi = m.U_OdenmeTarihi, FinekraBanka = m.U_BankaHesabi?.Split(" · ")[0], FinekraTutar = m.U_Durum == "ÖDENDİ" ? m.U_TutarTL : null, FinekraAciklama = m.U_Durum == "ÖDENDİ" ? m.U_DekontNo : null })).ToList();
            ViewBag.FinekraHareketler = new List<R123_BankaHareketiViewModel>();
            ViewBag.KasaListesi = new List<object>(); ViewBag.CariListesi = new List<object>(); ViewBag.HesapListesi = new List<object>();
            OrnekDoldurucu.Hazirla(this);
            return View("Eski", model);
        }

        // ---------- modern ekran verisi ----------
        [HttpGet("Veri")]
        public IActionResult Veri(string sirket, string bas, string bit, string gun)
        {
            if (string.Equals(sirket, "tumu", StringComparison.OrdinalIgnoreCase) || !CekAkibetOrnek.Sirketler.Any(s => s.DbName == sirket)) sirket = null; // konsolide
            var b1 = DateTime.TryParse(bas, CultureInfo.InvariantCulture, DateTimeStyles.None, out var d1) ? d1.Date : DateTime.Today.AddDays(-30);
            var b2 = DateTime.TryParse(bit, CultureInfo.InvariantCulture, DateTimeStyles.None, out var d2) ? d2.Date : DateTime.Today;
            var gunT = DateTime.TryParse(gun, CultureInfo.InvariantCulture, DateTimeStyles.None, out var dg) ? dg.Date : (b2 <= DateTime.Today ? b2 : DateTime.Today); // gün sonu mutabakatı günü
            var sirketler = CekAkibetOrnek.Sirketler.Where(s => string.IsNullOrEmpty(sirket) || s.DbName == sirket).ToList();
            var finekraListe = FinekraOrnek.Listele(string.IsNullOrEmpty(sirket) ? null : sirket, b1, b2);
            var fnkMap = finekraListe.Where(h => h.NakitAkisDocEntry != null).GroupBy(h => h.NakitAkisDb + "|" + h.NakitAkisDocEntry).ToDictionary(g => g.Key, g => g.First());
            var hepsi = Hareketler(sirketler, b1, b2);
            object HareketJson(R123_HareketViewModel h)
            {
                string dbName = CekAkibetOrnek.DbName(h.Sirket), anahtar = $"{h.DbKey}|{h.HesapTipi}|{h.IslemNo}"; bool nakitAkistan = (h.HesapTipi == "KASA" || h.HesapTipi == "BANKA" || h.HesapTipi == "KART" || h.HesapTipi == "GRUPICI") && h.IslemNo < 90000;
                fnkMap.TryGetValue(dbName + "|" + h.IslemNo, out var f);
                // Nakit Akış Planlama eşleşmesi: satır nakit akış ödemesinden üretildiyse kendisi; elden ödenmiş kasa çıkışı panelden "Nakit Akışa Ekle" ile eklendiyse eşlenen satır (KasaEslesmeleri)
                int? naDoc = nakitAkistan ? h.IslemNo : (int?)null; string naDb = dbName, naEslesme = nakitAkistan ? "Nakit Akış Ödemesi" : null;
                if (naDoc == null && h.HesapTipi == "KASA" && FinekraOrnek.KasaEslesmeleri.TryGetValue(anahtar, out var ke)) { naDoc = ke.docEntry; naDb = ke.dbName; naEslesme = "Panelden Eklendi"; }
                var naSatir = naDoc != null ? NakitAkisOrnek.Bul(naDb, naDoc.Value) : null;
                // çek satırı: Çek Akıbeti kaydının güncel durumu (plan satırı, portföyde mi, gönderilebilir mi) — satırdan "Nakit Akışa Gönder" / "Tedarikçiye Çık" için
                var k = h.CekDocEntry != null ? CekAkibetOrnek.Bul(h.CekDocEntry.Value) : null; var plan = k?.PlanDocEntry != null ? NakitAkisOrnek.Bul(k.PlanDocEntry.Value) : null;
                // muhasebe fişi ("Fiş" sütunu): nakit akış satırının fişi; kasa fişleri ve çek giriş / ibraz fişleri ilk istendiğinde örnek olarak üretilir (plan satırlarının fişi yok)
                var fisNo = HareketFisi(h, anahtar, naSatir, k); var fisKaydi = fisNo == null ? null : MuhasebeOrnek.Bul(fisNo);
                return new
                {
                    fis = fisKaydi == null ? null : new { no = fisKaydi.No, kaynak = fisKaydi.Kaynak, tarih = fisKaydi.Tarih.ToString("yyyy-MM-dd"), sirket = fisKaydi.Sirket },
                    key = anahtar, dbKey = h.DbKey, dbName, sirket = h.Sirket, islemNo = h.IslemNo, tarih = h.KayitTarihi.ToString("yyyy-MM-dd"), hesapTipi = h.HesapTipi, kasaKodu = h.KasaKodu, kasaAdi = h.KasaAdi, karsiKod = h.KarsiHesapKodu, karsiAd = h.KarsiHesapAdi,
                    borc = h.Borc, alacak = h.Alacak, pb = h.ParaBirimi, aciklama = h.Aciklama, islemTipi = k != null ? k.IslemTipi : h.IslemTipi, yon = h.IslemYonu,   // çek / senet satırında belgenin kendi işlem tipi (dolaşım adımı satırları dahil)
                    onay = new { durum = h.OnayDurumu ?? "", kullanici = h.OnaylayanKullaniciAdi, tarih = h.OnayTarihi?.ToString("yyyy-MM-dd"), notBaslik = h.NotBasligi, notIcerik = h.NotIcerigi },
                    cek = h.HesapTipi == "CEK" || h.CekDocEntry != null ? new
                    {
                        docEntry = h.CekDocEntry, no = h.CekNumarasi, vade = h.CekVadeTarihi?.ToString("yyyy-MM-dd"), belge = h.CekBelge, planlananTedarikci = h.PlanlananTedarikci, planKaynak = h.PlanKaynak, planlamaTarihi = h.PlanlamaTarihi?.ToString("yyyy-MM-dd"), ibrazYeri = h.IbrazYeri, ibrazTuru = h.IbrazTuru, ibrazTarihi = h.IbrazTarihi?.ToString("yyyy-MM-dd"), ibrazBelgeNo = h.IbrazBelgeNo, kontrol = h.PlanKontrol,
                        // imzalı ibraz / ciro belgesi (Data/CekAkibetOrnek.cs): PDF oluştur → imzalat → yükle; önerilen belge no
                        ibrazBelgeOneri = k == null ? "" : CekAkibetOrnek.IbrazBelgeNoOner(k), ibrazBelgeImzali = k?.IbrazBelgeImzali ?? false, ibrazBelgeYolu = k?.IbrazBelgeYolu ?? "", ibrazBelgeDosya = k?.IbrazBelgeDosya ?? "", ibrazBelgeYukleme = k?.IbrazBelgeYukleme?.ToString("yyyy-MM-dd HH:mm"), ibrazBelgeYukleyen = k?.IbrazBelgeYukleyen ?? "",
                        durum = k?.IslemTuru, portfoyde = k?.Portfoyde ?? false, secilebilir = k?.Secilebilir ?? false, kullanim = k?.KullanimDurumu, sahip = k?.Sirket, sahipDb = k?.DbName, musteri = k?.Musteri, banka = k?.Banka, tutar = k?.Tutar, dolasim = k?.DolasimOzeti ?? "",
                        planDocEntry = k?.PlanDocEntry, planDb = plan?.U_KaynakFirma, planDurum = plan?.U_Durum, planTalimat = plan?.U_TalimatNo ?? "", cikisTalebi = plan?.U_CikisTalebi ?? "", planOnay = plan?.U_OnayDurumu ?? "", planLink = plan == null ? null : OdemeLink(plan),
                        // Dolaşım sütunu: Nakit Akış Planlama dolaşım planı adımları (eden → alan, tür, durum, tarih)
                        dolasimAdimlar = k == null ? null : k.Dolasim.Select(a => new { sira = a.Sira, eden = a.Eden, alan = a.Alan, tur = a.Tur, durum = a.Durum, tarih = (a.GercekTarih ?? a.PlanTarih).ToString("yyyy-MM-dd"), belgeNo = a.BelgeNo ?? "" }).ToList()
                    } : null,
                    // satır kaynağı: üreticide yazılır; panelden eklenip eşlenen kasa fişi satırında eklenen nakit akış satırı da yazılır
                    kaynak = h.Kaynak ?? "", kaynakDetay = (h.KaynakDetay ?? "") + (naEslesme == "Panelden Eklendi" ? $" · panelden Nakit Akış Planlama #{naDoc} eklendi" : ""),
                    // Kredi · Banka Kartı sekmesi: kart, taksit, ekstre dönemi, Finekra kart ekstresi ödemesi eşleşmesi
                    kart = h.HesapTipi == "KART" ? new { kart = h.Kart, taksit = h.Taksit, ekstreDonemi = h.EkstreDonemi, ekstreDurumu = h.EkstreDurumu, ekstreFnkId = h.EkstreFnkId, ekstreFnkNo = h.EkstreFnkNo ?? "" } : null,
                    // Temlik · Mahsup · Yansıtma sekmesi: ödeyen ≠ fatura sahibi; grup içi belge / bağlı modül kaydı ve kontrol
                    grup = h.HesapTipi == "GRUPICI" ? new { faturaSahibi = h.FaturaSahibi, odeyen = h.Odeyen, tur = h.GrupTur, belgeNo = h.GrupBelgeNo ?? "", belgeDurum = h.GrupBelgeDurum ?? "", sekil = h.GrupSekil ?? "", belgeLink = h.GrupBelgeLink ?? "", kayitNo = h.GrupKayitNo ?? "", kayitLink = h.GrupKayitLink ?? "", faturaSahibiFisNo = h.FaturaSahibiFisNo ?? "", odeyenFisNo = h.OdeyenFisNo ?? "", kontrol = h.GrupKontrol } : null,
                    // ortak sütunlar: Referans · No, İşlem Türü, Cari · Muhasebe Hesabı (hesap adı), döviz (tutar TL; dovizTutar · kur alt satır)
                    referans = h.Referans ?? "", islemTuruAdi = h.IslemTuruAdi ?? "", dovizTutar = h.DovizTutar, kur = h.Kur, karsiHesapAdi = HesapAdi(h.KarsiHesapKodu),
                    nakitAkisDocEntry = naDoc, nakitAkisLink = naDoc == null ? null : naSatir != null ? OdemeLink(naSatir) : $"/Rapor79?sirket={naDb}&sekme={(h.HesapTipi == "KASA" ? "nakit" : "havale")}&doc={naDoc}",
                    nakitAkis = naSatir == null ? null : new { docEntry = naSatir.DocEntry, dbName = naSatir.U_KaynakFirma, kurum = naSatir.U_Kurum, yontem = naSatir.U_OdemeYontemi, durum = naSatir.U_Durum, tutarTL = naSatir.U_TutarTL ?? 0, makbuz = naSatir.U_MakbuzNo ?? "", dekont = naSatir.U_DekontNo ?? "", talimat = naSatir.U_TalimatNo ?? "", planlanan = naSatir.U_PlanlananTarih?.ToString("yyyy-MM-dd"), odenme = naSatir.U_OdenmeTarihi?.ToString("yyyy-MM-dd"), eslesme = naEslesme },
                    fnk = f == null ? null : new { id = f.Id, no = f.No, durum = f.Durum, eslesme = f.Eslesme }
                };
            }
            var hareketler = hepsi.Where(h => h.HesapTipi != "BANKA").OrderByDescending(h => h.KayitTarihi).ThenBy(h => h.Sirket).ThenBy(h => h.IslemNo).Select(HareketJson).ToList(); // banka hareketleri Finekra sekmesinde (üretilmiş BANKA satırları yalnız eski görünümde)
            var bankaBak = sirketler.SelectMany(s => NakitAkisOrnek.Bakiyeler(s.DbName).Where(b => b.BankaKasa == "BANKA").Select((b, i) => new { islemTipi = "R", dbName = s.DbName, sirket = s.Ad, hesapKodu = "102.01." + (i + 1).ToString("000"), hesapAdi = b.Detay, pb = b.PB, sapTL = b.TutarTL, sapDoviz = b.Tutar, finekraTL = b.TutarTL + (i == 1 ? 12_500m : 0), finekraDoviz = b.Tutar + (i == 1 ? 12_500m : 0), fark = (i == 1 ? 12_500m : 0), guncelleme = b.GuncellenmeTarihi?.ToString("yyyy-MM-dd") })).ToList();
            var kasaBak = sirketler.SelectMany(s => NakitAkisOrnek.Bakiyeler(s.DbName).Where(b => b.BankaKasa == "KASA").Select(b => new { dbName = s.DbName, sirket = s.Ad, hesapKodu = "100.01.001", hesapAdi = b.Detay, pb = b.PB, tl = b.TutarTL, doviz = b.Tutar, guncelleme = b.GuncellenmeTarihi?.ToString("yyyy-MM-dd") })).ToList();
            object Ozet(string tip) { var l = hepsi.Where(h => h.HesapTipi == tip).ToList(); return new { girisAdet = l.Count(h => h.IslemYonu == "Giriş"), giris = l.Sum(h => h.Borc), cikisAdet = l.Count(h => h.IslemYonu == "Çıkış"), cikis = l.Sum(h => h.Alacak), onayBekleyen = l.Count(h => string.IsNullOrEmpty(h.OnayDurumu)), eksik = l.Count(h => h.OnayDurumu == "EKSİK"), farkli = l.Count(h => h.PlanKontrol == "Farklı") }; }
            var eslesmeyen = finekraListe.Where(h => h.NakitAkisDocEntry == null && !h.Giris && h.IslemTuru != "Virman").ToList(); var bekleyen = finekraListe.Where(h => h.Durum != "Onaylandı").ToList();
            // gün sonu mutabakatı (şirket × gün): gün içi onay → kalan bakiyeler → fiziksel sayım
            var gunSonu = sirketler.Select(s => GunSonuJson(s, gunT)).ToList(); var gsKayit = sirketler.Select(s => GunSonuOrnek.Bul(s.DbName, gunT)).ToList();
            int gsGunIci = gsKayit.Count(g => g != null && g.GunIciDurum == "Onaylandı"), gsSayim = gsKayit.Count(g => g != null && g.SayimDurumu == "Onaylandı"), gsEksik = gsKayit.Count(g => g != null && g.SayimDurumu == "Eksik / Fazla");
            var bildirimler = GunSonuOrnek.Bildirimler(sirket);
            // ayrıntılı bakiyeler (Bakiyeler sekmesi): şirket bazında nakit kasa, banka toplamı, çek / senet portföyü X · R (adet, tutar, kullanılabilir, planlı)
            // planlı düzenli ödemeler (Data/DuzenliOdemeOrnek.cs): bu ay için akmamış aktif kayıtlar her açılışta tamamlanır (ay başı otomatik işi)
            var dzOto = DuzenliOdemeOrnek.OtomatikAkit("Sistem (otomatik)"); var dzListe = DuzenliOdemeOrnek.Listele(sirket);
            var kasaDetay = sirketler.Select(s =>
            {
                var bak = NakitAkisOrnek.Bakiyeler(s.DbName); var port = CekAkibetOrnek.Kayitlar.Where(k => k.Sirket == s.Ad && k.Portfoyde).ToList();
                // bugün itibarıyla portföy (gün sonu mutabakatıyla aynı ölçü); ileri tarihli portföy girişleri ayrıca sayılır
                object P(string belge, string tip) { var hepsi = port.Where(k => k.Belge == belge && k.IslemTipi == tip).ToList(); var l = hepsi.Where(k => k.PortfoyGiris.Date <= DateTime.Today).ToList(); var ileri = hepsi.Where(k => k.PortfoyGiris.Date > DateTime.Today).ToList(); var u = l.Where(k => k.KullanimDurumu == "Kullanılabilir").ToList(); var pl = l.Where(k => k.IslemTuru == "Planlandı").ToList(); return new { adet = l.Count, tutar = l.Sum(k => k.Tutar), kullanilabilirAdet = u.Count, kullanilabilir = u.Sum(k => k.Tutar), planliAdet = pl.Count, planli = pl.Sum(k => k.Tutar), ileriAdet = ileri.Count, ileri = ileri.Sum(k => k.Tutar) }; }
                return new { dbName = s.DbName, sirket = s.Ad, nakit = bak.Where(b => b.BankaKasa == "KASA").Sum(b => b.TutarTL), nakitDetay = string.Join(" · ", bak.Where(b => b.BankaKasa == "KASA").Select(b => b.Detay)), banka = bak.Where(b => b.BankaKasa == "BANKA").Sum(b => b.TutarTL), bankaHesap = bak.Count(b => b.BankaKasa == "BANKA"), cekX = P("Çek", "X"), cekR = P("Çek", "R"), senetX = P("Senet", "X"), senetR = P("Senet", "R") };
            }).ToList();
            // ---- Durum Özeti sekmesi: şirket bazında durum tablosu, bugün ödenecek / gecikmiş ödemeler (banka hareketi var mı), vadesi gelen planlı çekler, senkron bilgisi
            var bugun = DateTime.Today;
            var sirketDurum = sirketler.Select(s =>
            {
                var fl = finekraListe.Where(h => h.DbName == s.DbName).ToList(); var hl = hepsi.Where(h => h.Sirket == s.Ad).ToList(); var od = NakitAkisOrnek.Odemeler(s.DbName);
                var acik = od.Where(m => m.U_Durum != "ÖDENDİ" && m.U_PlanlananTarih != null && m.U_PlanlananTarih.Value.Date <= bugun).ToList(); var bugunOd = od.Where(m => m.U_Durum == "ÖDENDİ" && m.U_OdenmeTarihi?.Date == bugun).ToList();
                var planli = CekAkibetOrnek.Kayitlar.Where(k => k.Sirket == s.Ad && k.IslemTuru == "Planlandı").ToList(); var gs = GunSonuOrnek.Bul(s.DbName, gunT); var bak = NakitAkisOrnek.Bakiyeler(s.DbName);
                return new
                {
                    dbName = s.DbName, sirket = s.Ad, finekra = fl.Count, finekraBekleyen = fl.Count(h => h.Durum != "Onaylandı"), sapYok = fl.Count(h => string.IsNullOrEmpty(h.YevmiyeNo)), sapYokTutar = fl.Where(h => string.IsNullOrEmpty(h.YevmiyeNo)).Sum(h => h.Tutar), eslesmeyen = fl.Count(h => h.NakitAkisDocEntry == null && !h.Giris && h.IslemTuru != "Virman"),
                    kasaOnay = hl.Count(h => h.HesapTipi == "KASA" && string.IsNullOrEmpty(h.OnayDurumu)), cekFarkli = hl.Count(h => h.HesapTipi == "CEK" && h.PlanKontrol == "Farklı"), cekEksik = hl.Count(h => h.HesapTipi == "CEK" && h.OnayDurumu == "EKSİK"),
                    gecikmis = acik.Count(m => m.U_PlanlananTarih.Value.Date < bugun), gecikmisTutar = acik.Where(m => m.U_PlanlananTarih.Value.Date < bugun).Sum(m => m.U_TutarTL ?? 0), bugunPlanli = acik.Count(m => m.U_PlanlananTarih.Value.Date == bugun), bugunPlanliTutar = acik.Where(m => m.U_PlanlananTarih.Value.Date == bugun).Sum(m => m.U_TutarTL ?? 0),
                    bugunOdenen = bugunOd.Count, bugunOdenenTutar = bugunOd.Sum(m => m.U_TutarTL ?? 0), planliCek = planli.Count, planliCekTutar = planli.Sum(k => k.Tutar), planliVade = planli.Count(k => k.Vade <= bugun.AddDays(7)),
                    gmyBekleyen = od.Count(m => !string.IsNullOrEmpty(m.U_CikisTalebi) && m.U_OnayDurumu != "Onaylandı" && m.U_Durum != "ÖDENDİ"), nakitOnay = od.Count(m => m.U_OdemeYontemi == "Nakit" && m.U_OnayDurumu == "Onay Bekliyor" && m.U_Durum != "ÖDENDİ"),
                    acikTalimat = TalimatOrnek.Listele(s.DbName).Count(t => !t.Kapandi), gunIci = gs?.GunIciDurum ?? "Bekliyor", sayim = gs?.SayimDurumu ?? "Bekliyor",
                    banka = bak.Where(b => b.BankaKasa == "BANKA").Sum(b => b.TutarTL), nakit = bak.Where(b => b.BankaKasa == "KASA").Sum(b => b.TutarTL)
                };
            }).ToList();
            var odemeler = sirketler.SelectMany(s => NakitAkisOrnek.Odemeler(s.DbName).Where(m => m.U_Durum != "ÖDENDİ" && m.U_PlanlananTarih != null && m.U_PlanlananTarih.Value.Date <= bugun.AddDays(3)).Select(m =>
            {
                fnkMap.TryGetValue(s.DbName + "|" + m.DocEntry, out var f);
                return new { docEntry = m.DocEntry, islemTipi = m.U_IslemTipi ?? "", dbName = s.DbName, sirket = s.Ad, kurum = m.U_Kurum, yontem = m.U_OdemeYontemi, belge = $"{m.U_BagliBelgeTipi} {m.U_FaturaSiparisNo}".Trim(), urun = m.U_UrunHizmet, tutarTL = m.U_TutarTL ?? 0, tutar = m.U_Tutar ?? 0, pb = m.U_ParaBirimi, planlanan = m.U_PlanlananTarih?.ToString("yyyy-MM-dd"), gecikme = (bugun - m.U_PlanlananTarih.Value.Date).Days, durum = m.U_Durum, talimatNo = m.U_TalimatNo ?? "", onay = m.U_OnayDurumu ?? "", cikisTalebi = m.U_CikisTalebi ?? "", cekNolar = m.U_CekNolar ?? "", link = OdemeLink(m), fnk = f == null ? null : new { id = f.Id, no = f.No, durum = f.Durum, sap = !string.IsNullOrEmpty(f.YevmiyeNo) } };
            })).OrderBy(x => x.planlanan).ThenBy(x => x.sirket).Take(120).ToList();
            var planliCekler = CekAkibetOrnek.Kayitlar.Where(k => k.IslemTuru == "Planlandı" && (string.IsNullOrEmpty(sirket) || k.DbName == sirket)).OrderBy(k => k.Vade).Take(80).Select(k =>
            {
                var plan = k.PlanDocEntry != null ? NakitAkisOrnek.Bul(k.PlanDocEntry.Value) : null;
                return new { cekDocEntry = k.DocEntry, no = k.No, belge = k.Belge, tip = k.IslemTipi, sirket = k.Sirket, dbName = k.DbName, musteri = k.Musteri, banka = k.Banka, vade = k.Vade.ToString("yyyy-MM-dd"), vadeGun = (k.Vade - bugun).Days, tutar = k.Tutar, planlananTedarikci = k.PlanlananTedarikci, planlamaTarihi = k.PlanlamaTarihi?.ToString("yyyy-MM-dd"), planlayan = k.Planlayan, planDocEntry = k.PlanDocEntry, planDb = plan?.U_KaynakFirma, planDurum = plan?.U_Durum ?? "", planTalimat = plan?.U_TalimatNo ?? "", cikisTalebi = plan?.U_CikisTalebi ?? "", planOnay = plan?.U_OnayDurumu ?? "", planLink = plan == null ? null : OdemeLink(plan), dolasim = k.DolasimOzeti, kontrol = k.Kontrol, ibrazYeri = k.IbrazYeri, ibrazTuru = k.IbrazTuru, ibrazBelgeNo = k.IbrazBelgeNo, ibrazBelgeOneri = CekAkibetOrnek.IbrazBelgeNoOner(k), ibrazBelgeImzali = k.IbrazBelgeImzali, ibrazBelgeYolu = k.IbrazBelgeYolu, ibrazBelgeDosya = k.IbrazBelgeDosya };
            }).ToList();
            var senkron = new { finekraSonAkis = FinekraOrnek.SonAkis.ToString("yyyy-MM-dd HH:mm"), cekAkibetSurum = CekAkibetOrnek.Gunluk.Count + CekAkibetOrnek.Hareketler.Count, nakitAkisGunluk = NakitAkisOrnek.Gunluk(string.IsNullOrEmpty(sirket) ? null : sirket).Count, acikTalimat = TalimatOrnek.Listele(string.IsNullOrEmpty(sirket) ? null : sirket).Count(t => !t.Kapandi), sonTalimat = TalimatOrnek.Listele(string.IsNullOrEmpty(sirket) ? null : sirket).FirstOrDefault()?.No ?? "" };
            return Json(new
            {
                ozetTab = new { sirketDurum, odemeler, planliCekler, senkron }, secenekler = new { belgeTipleri = NakitAkisOrnek.BelgeTipleri, yontemler = new[] { "Havale / EFT", "Nakit", "Çek", "Senet", "Kredi Kartı / Banka Kartı", "Diğer" }, bankaHesaplari = NakitAkisOrnek.BankaHesaplari, kasalar = NakitAkisOrnek.Kasalar, tedarikciler = CekOrnek.TedarikciAdlari, paraBirimleri = NakitAkisOrnek.Kurlar.Keys.ToArray() },
                success = true, bugun = DateTime.Today.ToString("yyyy-MM-dd"), bas = b1.ToString("yyyy-MM-dd"), bit = b2.ToString("yyyy-MM-dd"), kullanici = Kullanici,
                sirketler = CekAkibetOrnek.Sirketler.Select(s => new { ad = s.Ad, dbName = s.DbName, dbKey = s.DbKey }),
                hareketler, finekra = finekraListe.Select(FinekraOrnek.Json).ToList(), eslesme = FinekraOrnek.NakitAkisEslesme(string.IsNullOrEmpty(sirket) ? null : sirket, b1, b2),
                bakiyeler = new { banka = bankaBak, kasa = kasaBak, detay = kasaDetay },
                ozet = new { kasa = Ozet("KASA"), banka = Ozet("BANKA"), cek = Ozet("CEK"), finekra = new { toplam = finekraListe.Count, bekleyen = bekleyen.Count, bekleyenTutar = bekleyen.Sum(h => h.Tutar), eslesmeyen = eslesmeyen.Count, eslesmeyenTutar = eslesmeyen.Sum(h => h.Tutar), onayli = finekraListe.Count(h => h.Durum == "Onaylandı"), giris = finekraListe.Where(h => h.Giris).Sum(h => h.Tutar), cikis = finekraListe.Where(h => !h.Giris).Sum(h => h.Tutar), girisAdet = finekraListe.Count(h => h.Giris), cikisAdet = finekraListe.Count(h => !h.Giris), sapYok = finekraListe.Count(h => string.IsNullOrEmpty(h.YevmiyeNo)), sapYokTutar = finekraListe.Where(h => string.IsNullOrEmpty(h.YevmiyeNo)).Sum(h => h.Tutar), sonAkis = FinekraOrnek.SonAkis.ToString("yyyy-MM-dd HH:mm") }, bakiyeFark = bankaBak.Sum(b => b.fark), gunSonu = new { toplam = sirketler.Count, gunIciOnayli = gsGunIci, bakiyeOnayli = gsSayim, eksikFazla = gsEksik, acikBildirim = bildirimler.Count(b => b.Durum == "Açık") } },
                cariler = FinekraOrnek.Cariler(string.IsNullOrEmpty(sirket) ? null : sirket), hesaplar = FinekraOrnek.KarsiHesaplar.Select(k => new { kod = k.Kod, ad = k.Ad }), islemTurleri = FinekraOrnek.IslemTurleri,
                gunluk = FinekraOrnek.GunlukListesi(string.IsNullOrEmpty(sirket) ? null : sirket).Select(g => new { tarih = g.Tarih.ToString("yyyy-MM-dd HH:mm"), g.Kullanici, g.Sirket, g.No, g.Islem, g.Aciklama, islemTipi = FinekraOrnek.GunlukTip(g) }),
                gun = gunT.ToString("yyyy-MM-dd"), gunSonu, uyum = sirketler.Select(s => UyumJson(s, gunT)).ToList(), duzeltmeNedenleri = GunSonuOrnek.DuzeltmeNedenleri, ilgililer = GunSonuOrnek.Ilgililer().Select(x => new { ad = x.Ad, unvan = x.Unvan }).ToList(),
                // günlük kontrol takibi: son 7 gün × şirket — gün içi onayı verildi mi, sayım yapıldı mı, açık / toplam düzeltme talebi
                kontrol = Enumerable.Range(0, 7).Select(n => DateTime.Today.AddDays(-n)).Select(d => new { gun = d.ToString("yyyy-MM-dd"), sirketler = sirketler.Select(s => { var kg = GunSonuOrnek.Bul(s.DbName, d); return new { dbName = s.DbName, gunIci = kg?.GunIciDurum ?? "Bekliyor", sayim = kg?.SayimDurumu ?? "Bekliyor", sayilan = kg?.Sayim.Count ?? 0, acik = bildirimler.Count(b => b.DbName == s.DbName && b.Gun == d && b.Durum == "Açık"), talep = bildirimler.Count(b => b.DbName == s.DbName && b.Gun == d) }; }).ToList() }).ToList(),
                bildirimler = bildirimler.Select(GunSonuOrnek.BildirimJson).ToList(),
                duzenli = new { liste = dzListe.Select(DuzenliOdemeOrnek.Json).ToList(), ozet = DuzenliOdemeOrnek.Ozet(dzListe), sorumlu = DuzenliOdemeOrnek.Sorumlu, odemeSekilleri = DuzenliOdemeOrnek.OdemeSekilleri, kategoriler = DuzenliOdemeOrnek.Kategoriler, sirketler = CekAkibetOrnek.Sirketler.Select(s => s.Ad).ToList(), otomatik = dzOto.eklenen, otomatikMesaj = dzOto.mesaj },
                sorumlular = new { gunIci = new { ad = GunSonuOrnek.GunIciSorumlu.Ad, unvan = GunSonuOrnek.GunIciSorumlu.Unvan }, kasa = new { ad = GunSonuOrnek.KasaSorumlu.Ad, unvan = GunSonuOrnek.KasaSorumlu.Unvan } }
            });
        }

        // ---------- gün sonu mutabakatı (Data/GunSonuOrnek.cs): 1) gün içi işlemler onayı — Ahmet Özkan · 2) kalan bakiyeler otomatik · 3) fiziksel sayım — Berk Berberoğlu ----------
        public class GunSonuIstek { public string DbName { get; set; } public string Gun { get; set; } public string Onaylayan { get; set; } public string Not { get; set; } public string SayimYapan { get; set; } public List<GsSayim> Sayim { get; set; } public bool Onayla { get; set; } public string BelgeNolar { get; set; } public int Id { get; set; } public string Cozum { get; set; } public string Atanan { get; set; } }
        static bool GunCoz(string s, out DateTime gun) => DateTime.TryParse(s, CultureInfo.InvariantCulture, DateTimeStyles.None, out gun);
        /// <summary>Günün kasa / banka / çek hareketleri, onaysız / eksik sayıları, Finekra bekleyenleri ve canlı kalan bakiyeler.</summary>
        static (List<R123_HareketViewModel> gunH, int onaysiz, int eksik, int fnkBekleyen, List<GsBakiye> canli) GunVerisi((string Ad, string DbName, string DbKey) s, DateTime gun)
        {
            var gunH = Hareketler(new List<(string Ad, string DbName, string DbKey)> { s }, gun, gun).Where(h => h.HesapTipi != "BANKA").ToList(); // banka hareketleri Finekra'dan izlenir (fnkBekleyen)
            int onaysiz = gunH.Count(h => string.IsNullOrEmpty(h.OnayDurumu)), eksik = gunH.Count(h => h.OnayDurumu == "EKSİK");
            int fnkBekleyen = FinekraOrnek.Listele(s.DbName, gun, gun).Count(h => h.Durum != "Onaylandı");
            var kasa = gunH.Where(h => h.HesapTipi == "KASA").ToList();
            var canli = GunSonuOrnek.Hesapla(s.DbName, gun, kasa.Count(h => h.IslemYonu == "Giriş"), kasa.Sum(h => h.Borc), kasa.Count(h => h.IslemYonu == "Çıkış"), kasa.Sum(h => h.Alacak));
            return (gunH, onaysiz, eksik, fnkBekleyen, canli);
        }
        static object GunSonuJson((string Ad, string DbName, string DbKey) s, DateTime gun) { var g = GunSonuOrnek.Bul(s.DbName, gun) ?? new GunSonu { DbName = s.DbName, Sirket = s.Ad, Gun = gun.Date }; var v = GunVerisi(s, gun); return GunSonuOrnek.Json(g, v.canli, v.gunH.Count, v.onaysiz, v.eksik, v.fnkBekleyen); }
        // ---------- MUHASEBE UYUMU sekmesi (7 Ara 2026): Muhasebe (Mizan) ↔ Çek Akıbeti ↔ Fiziksel Sayım (Berk), gün sonu düzeltmesi ----------
        // Kullanıcı: "muhasebe ile çıkışlar uyumlu mu; bir sütun Çek Akıbeti'nden gelmeli; Berk fiziksel sayım dinamik olmalı; eksik veya yanlış kayıt varsa mutlaka gün sonunda burada düzenlenmeli."
        // Çek Akıbeti sütunu = gün sonu kalan bakiye (GunSonuOrnek.Hesapla); kasa (nakit) satırında BOŞ (kullanıcı 8 Ara: "çek akıbeti raporunda kasa nakit olmaz"). Muhasebe = aynı bakiye − muhasebeye işlenmemiş (onaysız / eksik işaretli) gün içi girişler + işlenmemiş çıkışlar + düzeltme kayıtları.
        // ÖRNEK: bu kopyada SAP mizanı yok; muhasebe bakiyesi yukarıdaki kuralla türetilir. Canlıda sütun doğrudan mizandan (100 · 101 · 121) gelir, fark yine kayıt kayıt açıklanır.
        public class UyumIstek { public string DbName { get; set; } public string Gun { get; set; } public string Tur { get; set; } public int? Adet { get; set; } public decimal? Tutar { get; set; } public string Neden { get; set; } public string Aciklama { get; set; } public int Id { get; set; } }
        static string UyumTur(R123_HareketViewModel h)
        {
            if (h.HesapTipi == "KASA") return "Kasa (Nakit)";
            if (h.HesapTipi != "CEK" || h.CekDocEntry == null) return null;
            var k = CekAkibetOrnek.Bul(h.CekDocEntry.Value); return k == null ? null : $"{k.Belge} {k.IslemTipi}";
        }
        static bool UyumPlanSatiri(R123_HareketViewModel h) { string k = h.Kaynak ?? ""; return k == "Nakit Akış Planlama · Plan" || k == "Çek Akıbeti · Plan" || k == "Dolaşım Planı · Planlı Adım"; }
        static object UyumJson((string Ad, string DbName, string DbKey) s, DateTime gun)
        {
            var g = GunSonuOrnek.Bul(s.DbName, gun); var v = GunVerisi(s, gun); bool kesin = g != null && g.GunIciDurum == "Onaylandı";
            var bak = (kesin ? g.Bakiyeler : v.canli).Where(b => b.Sayilir).ToList(); var duz = GunSonuOrnek.Duzeltmeler(s.DbName, gun);
            decimal T(R123_HareketViewModel h) => h.Borc > 0 ? h.Borc : h.Alacak; bool Giris(R123_HareketViewModel h) => h.IslemYonu == "Giriş";
            var hepsi = v.gunH.Where(h => !UyumPlanSatiri(h)).Select(h => (h, tur: UyumTur(h))).Where(x => x.tur != null).ToList();
            var satirlar = bak.Select(b =>
            {
                bool kasa = b.Grup == "Kasa"; var hs = hepsi.Where(x => x.tur == b.Tur).Select(x => x.h).ToList();
                var bekleyen = hs.Where(h => h.OnayDurumu != "ONAYLANDI").ToList(); var islenen = hs.Where(h => h.OnayDurumu == "ONAYLANDI").ToList(); var dz = duz.Where(d => d.Tur == b.Tur).ToList();
                int mAdet = kasa ? 0 : b.Adet - bekleyen.Count(Giris) + bekleyen.Count(h => !Giris(h)) + dz.Sum(d => d.Adet);
                decimal mTutar = b.Tutar - bekleyen.Where(Giris).Sum(T) + bekleyen.Where(h => !Giris(h)).Sum(T) + dz.Sum(d => d.Tutar);
                var sy = g?.Sayim.FirstOrDefault(x => x.Tur == b.Tur); bool sayildi = sy != null && (sy.Adet != null || sy.Tutar != null);
                // 8 Ara 2026, kullanıcı: "çek akıbeti raporunda kasa nakit olmaz" → kasa satırında Çek Akıbeti karşılaştırması yok (muhasebe farkı aranmaz);
                // "Fark (Muhasebe − Akıbet) sütununu kaldır, Fark (Sayım − Akıbet) → Fark (Sayım − Mizan)" → sayım farkı muhasebe (mizan) bakiyesine göre hesaplanır.
                int mfA = kasa ? 0 : mAdet - b.Adet; decimal mfT = kasa ? 0 : Math.Round(mTutar - b.Tutar, 2);
                int sfA = !sayildi || kasa ? 0 : (sy.Adet ?? mAdet) - mAdet; decimal sfT = !sayildi ? 0 : Math.Round((sy.Tutar ?? mTutar) - mTutar, 2);
                string durum = mfA != 0 || mfT != 0 ? "Muhasebe Farkı" : !sayildi ? "Sayım Bekliyor" : sfA != 0 || sfT != 0 ? "Sayım Farkı" : "Uyumlu";
                return new
                {
                    tur = b.Tur, islemTipi = GunSonuOrnek.IslemTipi(b.Grup, b.Tur), grup = b.Grup, kod = b.Kod, kasa,
                    akibet = new { adet = b.Adet, tutar = b.Tutar, cikisAdet = b.CikisAdet, cikis = b.Cikis, girisAdet = b.GirisAdet, giris = b.Giris },
                    // muhasebeye işlenen çıkış / giriş = Çek Akıbeti çıkışı / girişi − işlenmemiş kayıtlar (iki sütun aynı tabandan; fark yalnız işlenmemiş kayıttan doğar)
                    muhasebe = new { adet = mAdet, tutar = mTutar, cikisAdet = Math.Max(0, b.CikisAdet - bekleyen.Count(h => !Giris(h))), cikis = Math.Max(0, b.Cikis - bekleyen.Where(h => !Giris(h)).Sum(T)), girisAdet = Math.Max(0, b.GirisAdet - bekleyen.Count(Giris)), giris = Math.Max(0, b.Giris - bekleyen.Where(Giris).Sum(T)) },
                    sayim = new { var = sayildi, adet = sy?.Adet, tutar = sy?.Tutar },
                    muhFark = new { adet = mfA, tutar = mfT }, sayimFark = new { adet = sfA, tutar = sfT }, durum,
                    bekleyen = bekleyen.Select(h => new { key = $"{h.DbKey}|{h.HesapTipi}|{h.IslemNo}", islemTipi = (h.CekDocEntry != null ? CekAkibetOrnek.Bul(h.CekDocEntry.Value)?.IslemTipi : null) ?? h.IslemTipi ?? "", yon = h.IslemYonu, tutar = T(h), islem = h.IslemTuruAdi ?? "", referans = h.Referans ?? h.CekNumarasi ?? "", cekNo = h.CekNumarasi ?? "", karsi = h.KarsiHesapAdi ?? "", aciklama = h.Aciklama ?? "", durum = h.OnayDurumu == "EKSİK" ? "Eksik / Kontrol" : "Onay Bekliyor", not = h.NotIcerigi ?? "" }).ToList(),
                    duzeltmeler = dz.Select(d => new { id = d.Id, tarih = d.Tarih.ToString("yyyy-MM-dd HH:mm"), kullanici = d.Kullanici, neden = d.Neden, adet = d.Adet, tutar = d.Tutar, aciklama = d.Aciklama }).ToList()
                };
            }).ToList();
            return new
            {
                dbName = s.DbName, sirket = s.Ad, gun = gun.ToString("yyyy-MM-dd"), kesin, sayimOnayli = g != null && g.SayimDurumu == "Onaylandı",
                sayimYapan = g?.SayimYapan ?? "", sayimTarihi = g?.SayimTarihi?.ToString("yyyy-MM-dd HH:mm"), satirlar,
                uyumsuz = satirlar.Count(x => x.durum != "Uyumlu"), bekleyenKayit = satirlar.Sum(x => x.bekleyen.Count)
            };
        }
        IActionResult UyumYanit((bool ok, string mesaj) r, (string Ad, string DbName, string DbKey) s, DateTime gun) => Json(new { success = r.ok, message = r.mesaj, uyum = UyumJson(s, gun) });
        /// <summary>Fiziksel sayım — anlık (Berk): satır yazıldığı anda kaydedilir.</summary>
        [HttpPost("UyumSayim")]
        public IActionResult UyumSayim([FromBody] UyumIstek i)
        {
            var s = SirketBul(i?.DbName); if (i == null || s.DbName == null || !GunCoz(i.Gun, out var gun)) return Json(new { success = false, message = "Şirket / gün geçersiz." });
            return UyumYanit(GunSonuOrnek.SayimAnlik(s.DbName, gun, i.Tur, i.Adet, i.Tutar, Kullanici), s, gun);
        }
        /// <summary>Gün sonu düzeltme kaydı (eksik / yanlış / mükerrer kayıt): muhasebe bakiyesini düzeltir.</summary>
        [HttpPost("UyumDuzelt")]
        public IActionResult UyumDuzelt([FromBody] UyumIstek i)
        {
            var s = SirketBul(i?.DbName); if (i == null || s.DbName == null || !GunCoz(i.Gun, out var gun)) return Json(new { success = false, message = "Şirket / gün geçersiz." });
            return UyumYanit(GunSonuOrnek.DuzeltmeEkle(s.DbName, gun, i.Tur, i.Neden, i.Adet ?? 0, i.Tutar ?? 0, i.Aciklama, Kullanici), s, gun);
        }
        [HttpPost("UyumDuzeltSil")]
        public IActionResult UyumDuzeltSil([FromBody] UyumIstek i)
        {
            var s = SirketBul(i?.DbName); if (i == null || s.DbName == null || !GunCoz(i.Gun, out var gun)) return Json(new { success = false, message = "Şirket / gün geçersiz." });
            return UyumYanit(GunSonuOrnek.DuzeltmeSil(i.Id, Kullanici), s, gun);
        }

        static (string Ad, string DbName, string DbKey) SirketBul(string dbName) => CekAkibetOrnek.Sirketler.FirstOrDefault(x => x.DbName == dbName);

        /// <summary>1) Gün içi işlemler onayı: günün onaysız kasa / banka / çek satırları toplu onaylanır (eksik / kontrol işaretliler hariç), kalan bakiyeler kesinleşir.</summary>
        [HttpPost("GunIciOnayla")]
        public IActionResult GunIciOnayla([FromBody] GunSonuIstek istek)
        {
            if (istek == null || !GunCoz(istek.Gun, out var gun)) return Json(new { success = false, message = "Şirket ve gün gerekli." });
            var s = SirketBul(istek.DbName); if (s.DbName == null) return Json(new { success = false, message = "Şirket bulunamadı." });
            if (!string.Equals((istek.Onaylayan ?? "").Trim(), GunSonuOrnek.GunIciSorumlu.Ad, StringComparison.OrdinalIgnoreCase)) return Json(new { success = false, message = $"Gün içi işlemleri yalnız {GunSonuOrnek.GunIciSorumlu.Ad} ({GunSonuOrnek.GunIciSorumlu.Unvan}) onaylar." });
            var mevcut = GunSonuOrnek.Bul(s.DbName, gun); if (mevcut != null && mevcut.GunIciDurum == "Onaylandı") return Json(new { success = false, message = $"{s.Ad} {gun:dd.MM.yyyy} gün içi işlemleri zaten onaylı ({mevcut.GunIciOnaylayan}, {mevcut.GunIciOnayTarihi:dd.MM.yyyy HH:mm})." });
            if (gun > DateTime.Today) return Json(new { success = false, message = "İleri tarih için gün sonu onayı verilemez." });
            var v = GunVerisi(s, gun); int onaylanan = 0;
            foreach (var h in v.gunH.Where(h => string.IsNullOrEmpty(h.OnayDurumu))) { FinekraOrnek.HareketOnayla($"{h.DbKey}|{h.HesapTipi}|{h.IslemNo}", "ONAYLANDI", "Gün içi işlemler onayı", GunSonuOrnek.GunIciSorumlu.Ad, false); onaylanan++; }
            var r = GunSonuOrnek.GunIciOnayla(s.DbName, gun, istek.Onaylayan, istek.Not, Kullanici, v.gunH.Count, onaylanan, v.eksik, v.fnkBekleyen, v.canli);
            if (r.ok) FinekraOrnek.GunlukEkle(s.Ad, $"Gün Sonu {gun:dd.MM.yyyy}", "Gün İçi Onay", r.mesaj, GunSonuOrnek.GunIciSorumlu.Ad);
            return Json(new { success = r.ok, message = r.mesaj, gunSonu = r.ok ? GunSonuJson(s, gun) : null });
        }
        [HttpPost("GunIciGeriAl")]
        public IActionResult GunIciGeriAl([FromBody] GunSonuIstek istek)
        {
            if (istek == null || !GunCoz(istek.Gun, out var gun)) return Json(new { success = false, message = "Şirket ve gün gerekli." });
            var s = SirketBul(istek.DbName); if (s.DbName == null) return Json(new { success = false, message = "Şirket bulunamadı." });
            var r = GunSonuOrnek.GunIciGeriAl(s.DbName, gun, Kullanici); if (r.ok) FinekraOrnek.GunlukEkle(s.Ad, $"Gün Sonu {gun:dd.MM.yyyy}", "Gün İçi Onay Geri Alındı", r.mesaj, Kullanici);
            return Json(new { success = r.ok, message = r.mesaj, gunSonu = r.ok ? GunSonuJson(s, gun) : null });
        }
        /// <summary>3) Fiziksel sayım: Onayla=true → sistemle birebir eşleşmeli (bakiyeler onaylanır); Onayla=false → eksik / fazla bildirimi.</summary>
        [HttpPost("GunSonuSayim")]
        public IActionResult GunSonuSayim([FromBody] GunSonuIstek istek)
        {
            if (istek == null || !GunCoz(istek.Gun, out var gun)) return Json(new { success = false, message = "Şirket ve gün gerekli." });
            var s = SirketBul(istek.DbName); if (s.DbName == null) return Json(new { success = false, message = "Şirket bulunamadı." });
            var r = GunSonuOrnek.SayimKaydet(s.DbName, gun, istek.SayimYapan, istek.Sayim, istek.Onayla, istek.Not, istek.BelgeNolar, Kullanici, istek.Atanan);
            if (r.ok) FinekraOrnek.GunlukEkle(s.Ad, $"Gün Sonu {gun:dd.MM.yyyy}", istek.Onayla ? "Bakiye Onayı" : "Eksik / Fazla Bildirimi", r.mesaj, GunSonuOrnek.KasaSorumlu.Ad);
            return Json(new { success = r.ok, message = r.mesaj, gunSonu = r.ok ? GunSonuJson(s, gun) : null });
        }
        [HttpPost("GunSonuBildirimCoz")]
        public IActionResult GunSonuBildirimCoz([FromBody] GunSonuIstek istek)
        {
            if (istek == null) return Json(new { success = false, message = "Veri yok." });
            var r = GunSonuOrnek.BildirimCoz(istek.Id, istek.Cozum, Kullanici);
            if (r.ok) FinekraOrnek.GunlukEkle(r.b.Sirket, $"Gün Sonu {r.b.Gun:dd.MM.yyyy}", "Bildirim Çözüldü", $"{r.b.Tur} {r.b.Yon} · {r.b.Cozum}", Kullanici);
            return Json(new { success = r.ok, message = r.mesaj, bildirim = r.b == null ? null : GunSonuOrnek.BildirimJson(r.b) });
        }
        /// <summary>Sayım yardımcısı: gün sonu itibarıyla portföydeki belgeler (tür: "Çek X", "Senet R" …).</summary>
        // ---------- DÜZELTME TALEBİ · KALEM DÖKÜMÜ (7 Ara 2026) ----------
        // Kullanıcı: "Gün Sonu Mutabakatı sekmesinde rakamlara tıkladığında onay verecek kişi o rakamı oluşturan işlemlerin dökümünü görebilmeli, kalem kalem;
        // sıkıntı varsa o kalemi seçip not düşebilmeli, ilgili kişiye atama yapabilsin" · "farkı muhasebeye veya ilgili kişiyi seçerek düzeltme gönderebileyim, not geçmişini görelim".
        public class TalepKalem { public string Key { get; set; } public string Metin { get; set; } public decimal Tutar { get; set; } }
        public class TalepIstek
        {
            public int Id { get; set; } public string DbName { get; set; } public string Gun { get; set; } public string Tur { get; set; } public string Kaynak { get; set; } public string Kolon { get; set; }
            public string Atanan { get; set; } public string Not { get; set; } public int Adet { get; set; } public decimal Tutar { get; set; }
            public int SistemAdet { get; set; } public decimal SistemTutar { get; set; } public int SayilanAdet { get; set; } public decimal SayilanTutar { get; set; } public List<TalepKalem> Kalemler { get; set; }
        }
        /// <summary>Düzeltme talebi aç: sayım farkı / muhasebe farkı (satır) ya da seçilen kalemler (her kalem için ayrı talep).</summary>
        [HttpPost("TalepAc")]
        public IActionResult TalepAc([FromBody] TalepIstek i)
        {
            var s = SirketBul(i?.DbName); if (i == null || s.DbName == null || !GunCoz(i.Gun, out var gun)) return Json(new { success = false, message = "Şirket / gün geçersiz." });
            if (i.Kaynak == "Kalem Notu")
            {
                if (i.Kalemler == null || i.Kalemler.Count == 0) return Json(new { success = false, message = "Not düşülecek kalemi seçin." });
                var sonuc = i.Kalemler.Select(k => GunSonuOrnek.TalepAc(s.DbName, gun, i.Tur, "Kalem Notu", "Kontrol", 0, k.Tutar, 0, 0, 0, 0, k.Metin, k.Key, i.Kolon, i.Atanan, i.Not, Kullanici)).ToList();
                if (sonuc.Any(x => !x.ok)) return Json(new { success = false, message = sonuc.First(x => !x.ok).mesaj });
                foreach (var x in sonuc) FinekraOrnek.GunlukEkle(s.Ad, $"Gün Sonu {gun:dd.MM.yyyy}", "Düzeltme Talebi", $"#{x.b.Id} · {i.Tur} · {x.b.Kalem} → {x.b.Atanan} · {x.b.Aciklama}", Kullanici);
                return Json(new { success = true, message = sonuc.Count == 1 ? sonuc[0].mesaj : $"{sonuc.Count} kalem için düzeltme talebi {i.Atanan} adına gönderildi." });
            }
            var r = GunSonuOrnek.TalepAc(s.DbName, gun, i.Tur, i.Kaynak, null, i.Adet, i.Tutar, i.SistemAdet, i.SistemTutar, i.SayilanAdet, i.SayilanTutar, "", "", "", i.Atanan, i.Not, Kullanici);
            if (r.ok) FinekraOrnek.GunlukEkle(s.Ad, $"Gün Sonu {gun:dd.MM.yyyy}", "Düzeltme Talebi", $"#{r.b.Id} · {r.b.Kaynak} · {r.b.Tur} → {r.b.Atanan}", Kullanici);
            return Json(new { success = r.ok, message = r.mesaj });
        }
        [HttpPost("TalepNot")] public IActionResult TalepNot([FromBody] TalepIstek i) { var r = GunSonuOrnek.TalepNot(i?.Id ?? 0, i?.Not, Kullanici); return Json(new { success = r.ok, message = r.mesaj }); }
        [HttpPost("TalepAta")] public IActionResult TalepAta([FromBody] TalepIstek i) { var r = GunSonuOrnek.TalepAta(i?.Id ?? 0, i?.Atanan, i?.Not, Kullanici); if (r.ok) FinekraOrnek.GunlukEkle(r.b.Sirket, $"Gün Sonu {r.b.Gun:dd.MM.yyyy}", "Talep Yeniden Atandı", $"#{r.b.Id} → {r.b.Atanan}", Kullanici); return Json(new { success = r.ok, message = r.mesaj }); }
        [HttpPost("TalepYenidenAc")] public IActionResult TalepYenidenAc([FromBody] TalepIstek i) { var r = GunSonuOrnek.TalepYenidenAc(i?.Id ?? 0, i?.Not, Kullanici); return Json(new { success = r.ok, message = r.mesaj }); }
        /// <summary>Gün sonu rakamının dökümü: o rakamı oluşturan kalemler (kasa hareketleri, banka hareketleri, çek / senet belgeleri). kolon: acilis | giris | cikis | kalan.</summary>
        [HttpGet("GunSonuDokum")]
        public IActionResult GunSonuDokum(string sirket, string gun, string tur, string kolon)
        {
            var s = SirketBul(sirket); if (s.DbName == null || !GunCoz(gun, out var g)) return Json(new { success = false, message = "Şirket / gün geçersiz." });
            g = g.Date; var v = GunVerisi(s, g); var kayit = GunSonuOrnek.Bul(s.DbName, g); bool kesin = kayit != null && kayit.GunIciDurum == "Onaylandı";
            var bak = (kesin ? kayit.Bakiyeler : v.canli).FirstOrDefault(b => b.Tur == tur); if (bak == null) return Json(new { success = false, message = "Bakiye satırı bulunamadı." });
            string tip = GunSonuOrnek.IslemTipi(bak.Grup, bak.Tur); bool hepsi = kolon == "kalan", gir = kolon == "giris" || hepsi, cik = kolon == "cikis" || hepsi; var l = new List<object>();
            object K(string key, DateTime? tarih, string no, string it, string yon, string islem, string karsi, string aciklama, decimal tutar, string durum, bool secilir = true) => new { key, tarih = tarih?.ToString("yyyy-MM-dd"), no = no ?? "", islemTipi = it ?? "", yon, islem = islem ?? "", karsi = karsi ?? "", aciklama = aciklama ?? "", tutar, durum = durum ?? "", secilir };
            decimal toplam = 0; int adet = 0;
            if (bak.Grup == "Kasa" || bak.Grup == "Banka")
            {
                if (kolon == "acilis" || hepsi) { l.Add(K("ACILIS|" + tur, g, "—", tip, "Açılış", "Açılış Bakiyesi", "", "önceki gün sonundan devir", bak.Acilis, "", false)); toplam += bak.Acilis; }
                if (bak.Grup == "Kasa")
                    foreach (var h in v.gunH.Where(h => h.HesapTipi == "KASA").OrderBy(h => h.IslemNo))
                    {
                        bool giris = h.IslemYonu == "Giriş"; if (giris ? !gir : !cik) continue; decimal t = giris ? h.Borc : h.Alacak, imzali = hepsi && !giris ? -t : t;
                        l.Add(K($"{h.DbKey}|{h.HesapTipi}|{h.IslemNo}", h.KayitTarihi, string.IsNullOrEmpty(h.Referans) ? "#" + h.IslemNo : h.Referans, h.IslemTipi, h.IslemYonu, h.IslemTuruAdi, h.KarsiHesapAdi, h.Aciklama, imzali, h.OnayDurumu == "ONAYLANDI" ? "Onaylandı" : h.OnayDurumu == "EKSİK" ? "Eksik / Kontrol" : "Onay Bekliyor")); toplam += imzali; adet++;
                    }
                else
                    foreach (var h in FinekraOrnek.Listele(s.DbName, g, g).Where(h => h.HesapKodu == bak.Kod).OrderBy(h => h.Tarih))
                    {
                        if (h.Giris ? !gir : !cik) continue; decimal imzali = hepsi && !h.Giris ? -h.Tutar : h.Tutar;
                        l.Add(K("FNK|" + h.Id, h.Tarih, h.No, FinekraOrnek.IslemTipi(h), h.Yon, h.IslemTuru, h.KarsiAd, h.Aciklama, imzali, h.Durum)); toplam += imzali; adet++;
                    }
            }
            else
            {
                var p = tur.Split(' '); var kl = CekAkibetOrnek.Kayitlar.Where(k => k.Sirket == s.Ad && k.Belge == p[0] && k.IslemTipi == p[1] && k.IslemTuru != "İade Edildi" && k.IslemTuru != "İptal Edildi").ToList();
                bool Portfoyde(CekKaydi k) => k.PortfoyGiris.Date <= g && (k.Portfoyde || (g < DateTime.Today && k.IbrazTarihi != null && k.IbrazTarihi.Value.Date > g));
                var port = kl.Where(Portfoyde).ToList(); var giris = kl.Where(k => k.PortfoyGiris.Date == g).ToList(); var cikis = kl.Where(k => k.IbrazTarihi != null && k.IbrazTarihi.Value.Date == g).ToList();
                var liste = kolon == "giris" ? giris : kolon == "cikis" ? cikis : kolon == "acilis" ? port.Except(giris).Concat(cikis).Distinct().ToList() : port;
                foreach (var k in liste.OrderBy(k => k.Vade))
                {
                    string yon = kolon == "giris" ? "Giriş" : kolon == "cikis" ? "Çıkış" : giris.Contains(k) ? "Bugün Girdi" : "Portföyde";
                    l.Add(K("CEK|" + k.DocEntry, kolon == "cikis" ? k.IbrazTarihi : k.PortfoyGiris, k.No, k.IslemTipi, yon, k.IslemTuru, k.Musteri, $"{k.Banka} · vade {k.Vade:dd.MM.yyyy}" + (kolon == "cikis" && !string.IsNullOrEmpty(k.IbrazYeri) ? " · → " + k.IbrazYeri : "") + (string.IsNullOrEmpty(k.PlanlananTedarikci) ? "" : " · plan → " + k.PlanlananTedarikci), k.Tutar, k.KullanimDurumu)); toplam += k.Tutar; adet++;
                }
            }
            bool belge = bak.Grup == "Çek" || bak.Grup == "Senet";
            decimal hucre = kolon == "acilis" ? bak.Acilis : kolon == "giris" ? bak.Giris : kolon == "cikis" ? bak.Cikis : bak.Tutar; int hucreAdet = kolon == "acilis" ? bak.AcilisAdet : kolon == "giris" ? bak.GirisAdet : kolon == "cikis" ? bak.CikisAdet : bak.Adet;
            var talepler = GunSonuOrnek.Bildirimler(s.DbName, g, g).Where(b => b.Kaynak == "Kalem Notu" && b.Tur == tur).Select(b => new { id = b.Id, key = b.KalemKey, durum = b.Durum, atanan = b.Atanan }).ToList();
            return Json(new { success = true, sirket = s.Ad, dbName = s.DbName, gun = g.ToString("yyyy-MM-dd"), tur, kolon, grup = bak.Grup, islemTipi = tip, belge, kesin, hucre, hucreAdet, toplam, adet, fark = Math.Round(hucre - toplam, 2), kalemler = l, talepler });
        }
        [HttpGet("GunSonuPortfoy")]
        public IActionResult GunSonuPortfoy(string sirket, string gun, string tur) { if (!GunCoz(gun, out var g)) g = DateTime.Today; return Json(new { success = true, data = GunSonuOrnek.Portfoy(sirket, g, tur) }); }

        // ---------- planlı düzenli ödemeler (Data/DuzenliOdemeOrnek.cs): her ay otomatik nakit akışa akar; elle akıt / gelecek ayı planla / kayıt / pasif ----------
        public class DuzenliIstek { public int Id { get; set; } public string Ay { get; set; } public string DbName { get; set; } public string Tedarikci { get; set; } public string UrunHizmet { get; set; } public string Sirket { get; set; } public string OdemeSekli { get; set; } public string Kategori { get; set; } public int Gun { get; set; } public decimal AylikTutar { get; set; } public string Not { get; set; } public string Durum { get; set; } }
        [HttpPost("DuzenliAkit")]
        public IActionResult DuzenliAkit([FromBody] DuzenliIstek istek)
        {
            if (istek == null) return Json(new { success = false, message = "Veri yok." });
            string db = string.IsNullOrEmpty(istek.DbName) || string.Equals(istek.DbName, "tumu", StringComparison.OrdinalIgnoreCase) ? null : istek.DbName;
            var r = DuzenliOdemeOrnek.Akit(string.IsNullOrEmpty(istek.Ay) ? DuzenliOdemeOrnek.BuAy : istek.Ay, Kullanici, db, istek.Id > 0 ? istek.Id : (int?)null);
            return Json(new { success = r.ok, message = r.mesaj, eklenen = r.eklenen, atlanan = r.atlanan });
        }
        [HttpPost("DuzenliKaydet")]
        public IActionResult DuzenliKaydet([FromBody] DuzenliIstek istek)
        {
            if (istek == null) return Json(new { success = false, message = "Veri yok." });
            var r = DuzenliOdemeOrnek.Kaydet(istek.Id, istek.Tedarikci, istek.UrunHizmet, istek.Sirket, istek.OdemeSekli, istek.Kategori, istek.Gun, istek.AylikTutar, istek.Not, Kullanici);
            if (r.ok) FinekraOrnek.GunlukEkle(r.d.Sirket, r.d.No, istek.Id > 0 ? "Düzenli Ödeme Güncellendi" : "Düzenli Ödeme Eklendi", $"{r.d.Tedarikci} · {r.d.UrunHizmet} · {r.d.OdemeSekli} · {r.d.AylikTutar.ToString("N2", Tr)} ₺ · gün {r.d.Gun}", Kullanici);
            return Json(new { success = r.ok, message = r.mesaj, kayit = r.d == null ? null : DuzenliOdemeOrnek.Json(r.d) });
        }
        [HttpPost("DuzenliDurum")]
        public IActionResult DuzenliDurum([FromBody] DuzenliIstek istek)
        {
            if (istek == null) return Json(new { success = false, message = "Veri yok." });
            var r = DuzenliOdemeOrnek.DurumDegistir(istek.Id, istek.Durum, Kullanici);
            if (r.ok) FinekraOrnek.GunlukEkle(r.d.Sirket, r.d.No, r.d.Durum == "Pasif" ? "Düzenli Ödeme Pasif" : "Düzenli Ödeme Aktif", r.mesaj, Kullanici);
            return Json(new { success = r.ok, message = r.mesaj, kayit = r.d == null ? null : DuzenliOdemeOrnek.Json(r.d) });
        }
        public class HareketOnayIstek { public string Key { get; set; } public string Durum { get; set; } public string Not { get; set; } }
        /// <summary>Kasa / Banka / Çek satırı onayı (ONAYLANDI | EKSİK | boş); bellek içi (Data/FinekraOrnek.cs HareketOnaylari).</summary>
        [HttpPost("HareketOnay")]
        public IActionResult HareketOnay([FromBody] HareketOnayIstek istek)
        {
            if (istek == null || string.IsNullOrEmpty(istek.Key)) return Json(new { success = false, message = "Veri yok." });
            FinekraOrnek.HareketOnayla(istek.Key, istek.Durum ?? "", istek.Not, Kullanici);
            return Json(new { success = true, message = istek.Durum == "EKSİK" ? "Satır eksik / kontrol gerekli olarak işaretlendi." : istek.Durum == "ONAYLANDI" ? "Satır onaylandı." : "Onay kaldırıldı.", onay = new { durum = istek.Durum ?? "", kullanici = Kullanici, tarih = DateTime.Today.ToString("yyyy-MM-dd"), notBaslik = istek.Durum == "EKSİK" ? "Eksik / kontrol" : (string.IsNullOrEmpty(istek.Not) ? null : "Not"), notIcerik = istek.Not } });
        }
        public class FinekraIstek { public int Id { get; set; } public string CariKod { get; set; } public string CariAd { get; set; } public string KarsiHesap { get; set; } public string Not { get; set; } public string DbName { get; set; } public int DocEntry { get; set; } public string BelgeTipi { get; set; } public string BelgeNo { get; set; } }
        /// <summary>Finekra hareketi onayı = SAP kaydı: cari / hesap / belge (fatura) → muhasebe fişi; eşleşmiş nakit akış satırı ÖDENDİ olur.</summary>
        [HttpPost("FinekraOnayla")]
        public IActionResult FinekraOnayla([FromBody] FinekraIstek istek) { if (istek == null) return Json(new { success = false, message = "Veri yok." }); var r = FinekraOrnek.Onayla(istek.Id, istek.CariKod, istek.CariAd, istek.KarsiHesap, istek.Not, Kullanici, istek.BelgeTipi, istek.BelgeNo); return Json(new { success = r.ok, message = r.mesaj, hareket = FinekraOrnek.Json(r.h) }); }
        /// <summary>SAP kaydı için belge adayları ("hangi faturaya istinaden"): eşleşmiş nakit akış satırının belgesi + carinin açık faturaları / siparişleri, tutar yakınlığına göre; en iyi aday öneri.</summary>
        [HttpGet("FinekraFaturalar")] public IActionResult FinekraFaturalar(int id, string cari) => Json(new { success = true, data = FinekraOrnek.FaturaAdaylari(id, cari) });

        // ---------- Nakit Akış Planlama ile senkron işlemler: eksik ödeme ekleme, çeki nakit akışa gönderme, planlı çeki tedarikçiye çıkarma ----------
        /// <summary>Nakit Akış Planlama derin bağlantısı: şirket, yöntem sekmesi ve satır (çekmece açılır).</summary>
        static string OdemeLink(NakitAkisViewModel m) => $"/Rapor79?sirket={m.U_KaynakFirma}&sekme={YontemSekme(m.U_OdemeYontemi)}&doc={m.DocEntry}";
        static string YontemSekme(string y) => y == "Nakit" ? "nakit" : y == "Çek" ? "cek" : y == "Senet" ? "senet" : y == "Havale / EFT" ? "havale" : y == "Kredi Kartı / Banka Kartı" ? "kredi" : y == "Mahsup" ? "mahsup" : y == "Temlik" ? "temlik" : y == "Yansıtma" ? "yansitma" : "diger";
        public class OdemeIstek { public string DbName { get; set; } public string Kurum { get; set; } public string Yontem { get; set; } public decimal Tutar { get; set; } public string PB { get; set; } public string PlanlananTarih { get; set; } public string BelgeTipi { get; set; } public string BelgeNo { get; set; } public string UrunHizmet { get; set; } public bool Odendi { get; set; } public string DekontNo { get; set; } public string Kasa { get; set; } public string BankaHesabi { get; set; } public int CekDocEntry { get; set; } public string Not { get; set; } public string IslemTipi { get; set; } public string KaynakKey { get; set; } }
        /// <summary>
        /// Eksik ödeme ekleme (gün içinde yapılmış ama nakit akışta olmayan ödeme ya da yeni plan): Nakit Akış Planlama'ya satır açılır; "ödendi" işaretliyse ÖDENDİ olur (fiş atılır, dekont / makbuz yazılır).
        /// Çek / senet seçildiyse belge satıra planlanır (Çek Akıbeti: Planlandı). Nakit satırı ödenmemişse GMY nakit onayına düşer.
        /// </summary>
        [HttpPost("OdemeEkle")]
        public IActionResult OdemeEkle([FromBody] OdemeIstek i)
        {
            if (i == null) return Json(new { success = false, message = "Veri yok." });
            var s = SirketBul(i.DbName ?? ""); if (s.DbName == null) return Json(new { success = false, message = "Şirket seçin." });
            var tarih = DateTime.TryParse(i.PlanlananTarih, CultureInfo.InvariantCulture, DateTimeStyles.None, out var pt) ? pt.Date : DateTime.Today;
            if (i.CekDocEntry > 0)
            {
                var c = NakitAkisOrnek.CekIcinSatirAc(i.CekDocEntry, i.Kurum, tarih, i.BelgeTipi, i.BelgeNo, i.UrunHizmet, Kullanici);
                if (c.ok) FinekraOrnek.GunlukEkle(s.Ad, $"Nakit Akış #{c.satir.DocEntry}", "Nakit Akışa Gönderildi", c.mesaj, Kullanici);
                return Json(new { success = c.ok, message = c.mesaj, satir = c.satir == null ? null : new { docEntry = c.satir.DocEntry, dbName = c.satir.U_KaynakFirma, link = OdemeLink(c.satir) } });
            }
            if (string.IsNullOrWhiteSpace(i.Kurum)) return Json(new { success = false, message = "Ödenecek cari (kurum) girin." });
            if (i.Tutar <= 0) return Json(new { success = false, message = "Tutar sıfırdan büyük olmalı." });
            string yontem = NakitAkisOrnek.OdemeYontemleri.Contains(i.Yontem ?? "") ? i.Yontem : "Havale / EFT"; string pb = string.IsNullOrEmpty(i.PB) ? "TRY" : i.PB.ToUpperInvariant(); decimal kur = NakitAkisOrnek.Kurlar.TryGetValue(pb, out var kk) ? kk : 1m;
            string belgeTipi = NakitAkisOrnek.BelgeTipleri.Contains(i.BelgeTipi ?? "") ? i.BelgeTipi : "Cari Bakiye";
            var gelen = new NakitAkisViewModel
            {
                U_Kurum = i.Kurum.Trim(), U_UrunHizmet = string.IsNullOrWhiteSpace(i.UrunHizmet) ? (belgeTipi == "Cari Bakiye" ? "Cari bakiye ödemesi" : belgeTipi + " ödemesi") : i.UrunHizmet.Trim(), U_OdemeYontemi = yontem, U_BagliBelgeTipi = belgeTipi, U_FaturaSiparisNo = belgeTipi == "Cari Bakiye" ? "" : (i.BelgeNo ?? "").Trim(),
                U_PlanlananTarih = tarih, U_SonOdemeTarihi = tarih, U_Tutar = i.Tutar, U_ParaBirimi = pb, U_Kur = kur, U_TutarTL = Math.Round(i.Tutar * kur, 2), U_IslemTipi = i.IslemTipi == "R" ? "R" : "X", U_TalepEden = Kullanici, U_Kasa = yontem == "Nakit" ? (string.IsNullOrEmpty(i.Kasa) ? NakitAkisOrnek.Kasalar[0] : i.Kasa) : "",
                U_Kaynak = i.Odendi ? "Gerçekleşen Ödemeler" : "Takip Paneli", U_Notlar = "Takip Paneli'nden eklendi" + (i.Odendi ? " (gün içi ödeme; nakit akışta eksikti)" : "") + (string.IsNullOrWhiteSpace(i.Not) ? "" : " · " + i.Not.Trim()), U_Satinalmaci = "", U_FaturaSahibi = s.Ad, U_OdeyenSirket = s.Ad
            };
            var m = NakitAkisOrnek.Ekle(s.DbName, gelen, Kullanici);
            if (yontem == "Havale / EFT" && !string.IsNullOrEmpty(i.BankaHesabi)) NakitAkisOrnek.AlanKaydet(s.DbName, m.DocEntry, "U_BankaHesabi", i.BankaHesabi, Kullanici);
            var ek = new List<string>();
            // Kasa sekmesindeki nakit akışta olmayan kasa çıkışından açıldıysa: açılan satır o hareketle eşlenir (Nakit Akış Planlama Eşleşmesi sütunu "Var" olur, satır ikinci kez listelenmez)
            bool kasadan = !string.IsNullOrEmpty(i.KaynakKey) && i.KaynakKey.Contains("|KASA|");
            if (kasadan) { lock (FinekraOrnek.Kilit) FinekraOrnek.KasaEslesmeleri[i.KaynakKey] = (s.DbName, m.DocEntry); ek.Add($"kasa hareketi #{i.KaynakKey.Split('|').Last()} ile eşlendi"); }
            if (i.Odendi)
            {
                if (!string.IsNullOrWhiteSpace(i.DekontNo)) NakitAkisOrnek.AlanKaydet(s.DbName, m.DocEntry, yontem == "Nakit" ? "U_MakbuzNo" : "U_DekontNo", i.DekontNo.Trim(), Kullanici);
                NakitAkisOrnek.OdendiIsaretle(s.DbName, m.DocEntry, "Takip Paneli · gün içi ödeme" + (string.IsNullOrWhiteSpace(i.DekontNo) ? "" : " " + i.DekontNo.Trim()), Kullanici, true, tarih);
                var m2 = NakitAkisOrnek.Bul(s.DbName, m.DocEntry); ek.Add("ÖDENDİ olarak kaydedildi" + (string.IsNullOrEmpty(m2?.U_YevmiyeNo) ? "" : $" · fiş {m2.U_YevmiyeNo}"));
                if (yontem == "Havale / EFT") ek.Add("banka hareketi Finekra akışında gelince bu satırla otomatik eşleşir");
            }
            else
            {   // 16 Kas 2026: ödenmemiş plan rapora doğrudan geçmez; Nakit Akış Planlama › Yeni Ödeme Kaydı › Departman Talepleri'nde onay bekler (gün içi ödenmiş kayıt = gerçekleşen ödeme, doğrudan geçer)
                NakitAkisOrnek.TalepBeklet(s.DbName, m.DocEntry, Kullanici);
                ek.Add("Nakit Akış Planlama › Departman Talepleri'nde onay bekliyor" + (yontem == "Nakit" ? $"; ayrıca nakit onayı ister ({string.Join(" / ", NakitAkisOrnek.NakitOnaycilari)})" : ""));
            }
            FinekraOrnek.GunlukEkle(s.Ad, $"Nakit Akış #{m.DocEntry}", i.Odendi ? "Ödeme Eklendi (Ödendi)" : "Ödeme Eklendi", $"{m.U_Kurum} · {yontem} · {m.U_TutarTL:N2} ₺ · {string.Join(" · ", ek)}", Kullanici);
            return Json(new { success = true, message = $"Nakit Akış Planlama #{m.DocEntry} açıldı: {m.U_Kurum} · {yontem} · {(m.U_TutarTL ?? 0).ToString("N2", Tr)} ₺ · {string.Join(" · ", ek)}.", satir = new { docEntry = m.DocEntry, dbName = s.DbName, link = OdemeLink(m) } });
        }
        /// <summary>
        /// "Ödeme Ekle" penceresi › Portföy ve Planlı Çek / Senet: tüm grup şirketlerinin (ya da seçilen şirketin) portföydeki çek / senetleri — kimden geldi, banka, vade (kalan gün), tutar, kullanım durumu,
        /// Çek Akıbeti işlem türü (Portföyde / Planlandı …), planlanan tedarikçi ve Nakit Akış Planlama plan satırı (durum, talimat, onay, bağlantı), dolaşım özeti. Satırdan "Bu Belgeyle Öde", "Planla", "İbraz / Ciro".
        /// </summary>
        [HttpGet("PortfoyCekler")]
        public IActionResult PortfoyCekler(string sirket)
        {
            if (string.Equals(sirket, "tumu", StringComparison.OrdinalIgnoreCase)) sirket = null; var bugun = DateTime.Today;
            var l = CekAkibetOrnek.Kayitlar.Where(k => k.Portfoyde && (string.IsNullOrEmpty(sirket) || k.DbName == sirket)).OrderBy(k => k.Vade).ThenBy(k => k.No).Select(k =>
            {
                var plan = k.PlanDocEntry != null ? NakitAkisOrnek.Bul(k.PlanDocEntry.Value) : null;
                return new { docEntry = k.DocEntry, sirket = k.Sirket, sahip = k.Sirket, dbName = k.DbName, no = k.No, belge = k.Belge, islemTipi = k.IslemTipi, musteri = k.Musteri, asilBorclu = k.AsilBorclu, banka = k.Banka, sube = k.Sube, vade = k.Vade.ToString("yyyy-MM-dd"), gun = (k.Vade.Date - bugun).Days, tutar = k.Tutar, pb = k.PB, portfoyGiris = k.PortfoyGiris.ToString("yyyy-MM-dd"),
                    islemTuru = k.IslemTuru, durum = k.IslemTuru, kullanimDurumu = k.KullanimDurumu, secilebilir = k.Secilebilir, uygunlukNedeni = k.UygunlukNedeni, portfoyde = true, planli = k.IslemTuru == "Planlandı" || k.PlanDocEntry != null,
                    planlananTedarikci = k.PlanlananTedarikci ?? "", planlamaTarihi = k.PlanlamaTarihi?.ToString("yyyy-MM-dd"), planlayan = k.Planlayan ?? "", planDocEntry = k.PlanDocEntry, planDb = plan?.U_KaynakFirma, planSirket = k.PlanSirket ?? "", planTarih = plan?.U_PlanlananTarih?.ToString("yyyy-MM-dd"), planGun = plan?.U_PlanlananTarih != null ? (plan.U_PlanlananTarih.Value.Date - bugun).Days : (int?)null,
                    ibrazYeri = k.IbrazYeri, ibrazTuru = k.IbrazTuru, ibrazBelgeNo = k.IbrazBelgeNo, ibrazBelgeOneri = CekAkibetOrnek.IbrazBelgeNoOner(k), ibrazBelgeImzali = k.IbrazBelgeImzali, ibrazBelgeYolu = k.IbrazBelgeYolu, ibrazBelgeDosya = k.IbrazBelgeDosya,
                    planDurum = plan?.U_Durum ?? "", planTalimat = plan?.U_TalimatNo ?? "", planOnay = plan?.U_OnayDurumu ?? "", cikisTalebi = plan?.U_CikisTalebi ?? "", planBelge = plan == null ? "" : $"{plan.U_BagliBelgeTipi} {plan.U_FaturaSiparisNo}".Trim(), planUrun = plan?.U_UrunHizmet ?? "", planLink = plan == null ? null : OdemeLink(plan), dolasim = k.DolasimOzeti, dolasimAdim = k.Dolasim.Count, dolasimGerceklesen = k.Dolasim.Count(a => a.Durum == "Gerçekleşti") };
            }).ToList();
            return Json(new { success = true, bugun = bugun.ToString("yyyy-MM-dd"), data = l, ozet = new { portfoy = l.Count, portfoyTutar = l.Sum(x => x.tutar), planli = l.Count(x => x.planli), planliTutar = l.Where(x => x.planli).Sum(x => x.tutar), plansiz = l.Count(x => !x.planli && x.secilebilir), plansizTutar = l.Where(x => !x.planli && x.secilebilir).Sum(x => x.tutar), vadesiGecmis = l.Count(x => x.gun < 0), buHafta = l.Count(x => x.gun >= 0 && x.gun <= 7), buHaftaTutar = l.Where(x => x.gun >= 0 && x.gun <= 7).Sum(x => x.tutar), uygunDegil = l.Count(x => !x.secilebilir) } });
        }
        public class CekIstek { public int CekDocEntry { get; set; } public string Tedarikci { get; set; } public string PlanlananTarih { get; set; } public string BelgeTipi { get; set; } public string BelgeNo { get; set; } public string UrunHizmet { get; set; } public string Tur { get; set; } public string IbrazYeri { get; set; } public string Not { get; set; } }
        /// <summary>Çek sekmesi › "Nakit Akışa Gönder": portföydeki belge için Nakit Akış Planlama'da çek / senet satırı açılır ve belge planlanır.</summary>
        [HttpPost("CekNakitAkisaGonder")]
        public IActionResult CekNakitAkisaGonder([FromBody] CekIstek i)
        {
            if (i == null) return Json(new { success = false, message = "Veri yok." });
            var tarih = DateTime.TryParse(i.PlanlananTarih, CultureInfo.InvariantCulture, DateTimeStyles.None, out var pt) ? pt.Date : (DateTime?)null;
            var r = NakitAkisOrnek.CekIcinSatirAc(i.CekDocEntry, i.Tedarikci, tarih, i.BelgeTipi, i.BelgeNo, i.UrunHizmet, Kullanici);
            if (r.ok) FinekraOrnek.GunlukEkle(CekAkibetOrnek.SirketAdi(r.satir.U_KaynakFirma), CekAkibetOrnek.Bul(i.CekDocEntry)?.No ?? "", "Nakit Akışa Gönderildi", r.mesaj, Kullanici);
            return Json(new { success = r.ok, message = r.mesaj, satir = r.satir == null ? null : new { docEntry = r.satir.DocEntry, dbName = r.satir.U_KaynakFirma, link = OdemeLink(r.satir) } });
        }
        /// <summary>Çek sekmesi › "Tedarikçiye Çık / Bankaya İbraz": planlı belge plan satırı üzerinden ciro / ibraz edilir (satır ÖDENDİ, fiş); planlanmamış belge GMY onayına düşer.</summary>
        [HttpPost("CekCikis")]
        public IActionResult CekCikis([FromBody] CekIstek i)
        {
            if (i == null) return Json(new { success = false, message = "Veri yok." });
            var k = CekAkibetOrnek.Bul(i.CekDocEntry); var r = NakitAkisOrnek.CekCikisYap(i.CekDocEntry, i.Tur, i.IbrazYeri, i.BelgeNo, i.Not, Kullanici);
            if (k != null && (r.ok || r.onayaDustu)) FinekraOrnek.GunlukEkle(k.Sirket, k.No, r.onayaDustu ? "Çek Çıkış Talebi (GMY)" : i.Tur == "Bankaya Tahsile Ver" ? "Bankaya İbraz" : "Tedarikçiye Ciro", r.mesaj, Kullanici);
            var plan = r.docEntry != null ? NakitAkisOrnek.Bul(r.docEntry.Value) : null;
            return Json(new { success = r.ok, message = r.mesaj, onayaDustu = r.onayaDustu, satir = plan == null ? null : new { docEntry = plan.DocEntry, dbName = plan.U_KaynakFirma, link = OdemeLink(plan) } });
        }
        // ---------- İBRAZ / CİRO BELGESİ: PDF oluştur (imzalatmak için) → imzalı belgeyi yükle (Çek Akıbeti, Çek Ekstre, Nakit Akış Planlama entegre) ----------
        /// <summary>Çek / senet ciro bordrosu ya da bankaya ibraz belgesi PDF'i: belge bilgileri, planlanan tedarikçi, Nakit Akış Planlama satırı, dolaşım, teslim eden / teslim alan imza alanları. Belge no çıkışta üretilecek numarayla aynıdır.</summary>
        [HttpGet("IbrazBelgesi")]
        public IActionResult IbrazBelgesi(int cekDocEntry, string tur, string yer, string belgeNo)
        {
            var k = CekAkibetOrnek.Bul(cekDocEntry); if (k == null) return NotFound("Belge bulunamadı.");
            bool bankaya = tur == "Bankaya Tahsile Ver" || k.IbrazTuru == "Bankaya İbraz"; string no = !string.IsNullOrWhiteSpace(belgeNo) ? belgeNo.Trim() : CekAkibetOrnek.IbrazBelgeNoOner(k, bankaya);
            string hedef = !string.IsNullOrWhiteSpace(yer) ? yer.Trim() : k.IbrazYeri != "" ? k.IbrazYeri : k.PlanlananTedarikci != "" ? k.PlanlananTedarikci : (bankaya ? "Banka" : "Tedarikçi");
            var plan = k.PlanDocEntry != null ? NakitAkisOrnek.Bul(k.PlanDocEntry.Value) : null; string sirket = k.Sirket;
            var b = new DaBelge { Baslik = bankaya ? "Çek / Senet İbraz Belgesi · Bankaya Tahsil" : "Çek / Senet Ciro Bordrosu · Tedarikçiye Teslim", AltBaslik = $"Belge No {no} · {sirket} · {DateTime.Today:dd.MM.yyyy}" + (k.IbrazYeri != "" ? $" · çıkış yapıldı: {k.IbrazTuru} → {k.IbrazYeri} {k.IbrazTarihi:dd.MM.yyyy}" : " · çıkış öncesi düzenlendi (imzalatılıp portala yüklenir)"), Sirket = sirket, Hazirlayan = Kullanici, Yatay = false };
            b.Ozet.Add(("Belge", $"{k.Belge} {k.No}")); b.Ozet.Add(("Tutar", $"{k.Tutar.ToString("N2", Tr)} {k.PB}")); b.Ozet.Add(("Vade", k.Vade.ToString("dd.MM.yyyy"))); b.Ozet.Add((bankaya ? "Tahsil Bankası" : "Teslim Alan Tedarikçi", hedef)); b.Ozet.Add(("İşlem Tipi", k.IslemTipi)); b.Ozet.Add(("Akıbet", k.IslemTuru));
            var bl = new DaBlok { Baslik = "Belge Bilgileri", Kolonlar = new List<string> { "Alan", "Değer" }, Sag = new List<bool> { false, false } };
            bl.Satirlar.Add(new[] { "Belge Türü · No", $"{k.Belge} · {k.No}" }); bl.Satirlar.Add(new[] { "Keşideci (Asıl Borçlu)", k.AsilBorclu ?? "" }); bl.Satirlar.Add(new[] { "Kimden Geldi (Ciro Eden)", k.Musteri ?? "" }); bl.Satirlar.Add(new[] { "Banka · Şube", $"{k.Banka} · {k.Sube}" }); bl.Satirlar.Add(new[] { "Vade", k.Vade.ToString("dd.MM.yyyy") }); bl.Satirlar.Add(new[] { "Tutar", $"{k.Tutar.ToString("N2", Tr)} {k.PB}" });
            bl.Satirlar.Add(new[] { "Portföy Şirketi", sirket }); bl.Satirlar.Add(new[] { "Planlanan Tedarikçi", k.PlanlananTedarikci == "" ? "—" : k.PlanlananTedarikci }); bl.Satirlar.Add(new[] { "Nakit Akış Planlama Satırı", plan == null ? "—" : $"#{plan.DocEntry} · {plan.U_Kurum} · {plan.U_BagliBelgeTipi} {plan.U_FaturaSiparisNo} · planlanan {plan.U_PlanlananTarih:dd.MM.yyyy} · {plan.U_Durum}" + (string.IsNullOrEmpty(plan.U_TalimatNo) ? "" : " · talimat " + plan.U_TalimatNo) });
            if (k.Dolasim.Count > 0) bl.Satirlar.Add(new[] { "Dolaşım Planı", k.DolasimOzeti });
            bl.Satirlar.Add(new[] { bankaya ? "İbraz Türü" : "Çıkış Türü", bankaya ? "Bankaya tahsile verme (vadesinde tahsil)" : "Tedarikçiye ciro (kapatılan borç: nakit akış satırı)" }); bl.Satirlar.Add(new[] { "Belge No", no }); b.Bloklar.Add(bl);
            var im = new DaBlok { Baslik = "Teslim · İmza", Kolonlar = new List<string> { "Teslim Eden (" + sirket + ")", bankaya ? "Teslim Alan (Banka)" : "Teslim Alan (Tedarikçi)" }, Sag = new List<bool> { false, false } };
            im.Satirlar.Add(new[] { "Ad Soyad: ______________________________", "Ad Soyad: ______________________________" }); im.Satirlar.Add(new[] { "Görev: ________________________________", "Görev / Ünvan: _________________________" }); im.Satirlar.Add(new[] { "Tarih: ____ / ____ / ________", "Tarih: ____ / ____ / ________" }); im.Satirlar.Add(new[] { "İmza · Kaşe:", "İmza · Kaşe:" }); im.Satirlar.Add(new[] { " ", " " }); im.Satirlar.Add(new[] { " ", " " });
            im.Not = $"Bu belge iki nüsha düzenlenir; biri {(bankaya ? "bankada" : "tedarikçide")}, imzalı nüsha taranıp portala yüklenir (Konsolide Finansal Takip Paneli › Çek › İmzalı Belgeyi Yükle). Yüklenen belge Çek Akıbeti Raporu, Çek Ekstre Raporu ve Nakit Akış Planlama satırında görünür. Belge no {no}; çıkış işlendiğinde Çek Akıbeti'ne bu numarayla yazılır."; b.Bloklar.Add(im);
            return File(DisaAktar.Pdf(b), "application/pdf", $"{(bankaya ? "IbrazBelgesi" : "CiroBordrosu")}_{k.No}_{no}.pdf");
        }
        /// <summary>İmzalı ibraz / ciro belgesini yükler; istenirse aynı adımda çıkışı da işler (planlı belge: tedarikçiye ciro / bankaya tahsil). Belge Çek Akıbeti kaydına bağlanır, plan satırı varsa Nakit Akış Planlama ekine de yazılır.</summary>
        [HttpPost("IbrazBelgesiYukle")]
        public IActionResult IbrazBelgesiYukle(Microsoft.AspNetCore.Http.IFormFile dosya, int cekDocEntry, string belgeNo, string not, bool ibrazEt, string tur, string yer)
        {
            var k = CekAkibetOrnek.Bul(cekDocEntry); if (k == null) return Json(new { success = false, message = "Belge bulunamadı." });
            var mesajlar = new List<string>(); object satir = null;
            if (ibrazEt && k.IbrazYeri == "")
            {
                var r = NakitAkisOrnek.CekCikisYap(cekDocEntry, string.IsNullOrEmpty(tur) ? "Tedarikçiye Ciro" : tur, yer, belgeNo, not, Kullanici);
                if (!r.ok && !r.onayaDustu) return Json(new { success = false, message = r.mesaj });
                FinekraOrnek.GunlukEkle(k.Sirket, k.No, r.onayaDustu ? "Çek Çıkış Talebi (GMY)" : tur == "Bankaya Tahsile Ver" ? "Bankaya İbraz" : "Tedarikçiye Ciro", r.mesaj, Kullanici); mesajlar.Add(r.mesaj);
                var plan = r.docEntry != null ? NakitAkisOrnek.Bul(r.docEntry.Value) : null; if (plan != null) satir = new { docEntry = plan.DocEntry, dbName = plan.U_KaynakFirma, link = OdemeLink(plan) };
                k = CekAkibetOrnek.Bul(cekDocEntry);
            }
            byte[] veri = null; string ad = dosya?.FileName;
            if (dosya != null && dosya.Length > 0) { if (dosya.Length > 8_000_000) return Json(new { success = false, message = "Dosya 8 MB'ı aşamaz." }); using (var ms = new System.IO.MemoryStream()) { dosya.CopyTo(ms); veri = ms.ToArray(); } }
            if (dosya == null && !ibrazEt) return Json(new { success = false, message = "İmzalı belge dosyasını seçin." });
            if (dosya != null)
            {
                var b = CekAkibetOrnek.IbrazBelgesiBagla(cekDocEntry, ad, dosya.ContentType, veri, Kullanici, not); if (!b.ok) return Json(new { success = false, message = b.mesaj }); mesajlar.Add(b.mesaj);
                // plan satırı varsa Nakit Akış Planlama ekine de yazılır (satır çekmecesi › Ekler: Ciro Bordrosu)
                if (k.PlanDocEntry != null) { var plan = NakitAkisOrnek.Bul(k.PlanDocEntry.Value); if (plan != null) { var e = NakitAkisOrnek.EkEkle(plan.U_KaynakFirma, plan.DocEntry, ad, "Ciro Bordrosu", $"İmzalı ibraz belgesi · {k.No} · {(string.IsNullOrEmpty(k.IbrazBelgeNo) ? belgeNo : k.IbrazBelgeNo)}", dosya.ContentType, veri, Kullanici); if (e.ok) mesajlar.Add($"Nakit Akış Planlama #{plan.DocEntry} ekine yazıldı."); } }
                FinekraOrnek.GunlukEkle(k.Sirket, k.No, "İmzalı İbraz Belgesi", $"{ad} yüklendi" + (k.IbrazYeri != "" ? $" · {k.IbrazTuru} → {k.IbrazYeri}" : ""), Kullanici);
            }
            k = CekAkibetOrnek.Bul(cekDocEntry);
            return Json(new { success = true, message = string.Join(" ", mesajlar), satir, cek = new { k.DocEntry, k.No, k.IslemTuru, k.IbrazYeri, k.IbrazTuru, k.IbrazBelgeNo, ibrazBelgeImzali = k.IbrazBelgeImzali, ibrazBelgeYolu = k.IbrazBelgeYolu, ibrazBelgeDosya = k.IbrazBelgeDosya } });
        }
        /// <summary>İmzalı ibraz belgesi dosyası (Çek Akıbeti, Çek Ekstre, Takip Paneli bağlantıları).</summary>
        [HttpGet("IbrazBelgeDosya")]
        public IActionResult IbrazBelgeDosya(int cek)
        {
            var k = CekAkibetOrnek.Bul(cek); if (k == null || !k.IbrazBelgeImzali) return NotFound("İmzalı ibraz belgesi yok.");
            if (k.IbrazBelgeVeri == null) return Content($"{k.IbrazBelgeDosya}: ön yüz örneğinde dosya içeriği yok.", "text/plain; charset=utf-8");
            return File(k.IbrazBelgeVeri, string.IsNullOrEmpty(k.IbrazBelgeTip) ? "application/octet-stream" : k.IbrazBelgeTip, k.IbrazBelgeDosya);
        }
        /// <summary>Nakit akışta karşılığı olmayan banka çıkışı → Nakit Akış Planlama'da ÖDENDİ satır.</summary>
        [HttpPost("FinekraNakitAkisaGonder")]
        public IActionResult FinekraNakitAkisaGonder([FromBody] FinekraIstek istek) { if (istek == null) return Json(new { success = false, message = "Veri yok." }); var r = FinekraOrnek.NakitAkisaGonder(istek.Id, Kullanici); return Json(new { success = r.ok, message = r.mesaj, hareket = FinekraOrnek.Json(r.h), satir = r.satir == null ? null : new { docEntry = r.satir.DocEntry, dbName = r.satir.U_KaynakFirma, link = $"/Rapor79?sirket={r.satir.U_KaynakFirma}&sekme=havale" } }); }
        [HttpPost("FinekraEslestir")]
        public IActionResult FinekraEslestir([FromBody] FinekraIstek istek) { if (istek == null) return Json(new { success = false, message = "Veri yok." }); var r = FinekraOrnek.Eslestir(istek.Id, istek.DbName, istek.DocEntry, Kullanici); return Json(new { success = r.ok, message = r.mesaj, hareket = FinekraOrnek.Json(r.h) }); }
        [HttpPost("FinekraEslesmeKaldir")]
        public IActionResult FinekraEslesmeKaldir([FromBody] FinekraIstek istek) { if (istek == null) return Json(new { success = false, message = "Veri yok." }); var r = FinekraOrnek.EslesmeKaldir(istek.Id, Kullanici); return Json(new { success = r.ok, message = r.mesaj, hareket = FinekraOrnek.Json(r.h) }); }
        /// <summary>Elle eşleştirme adayları (aynı şirkette bağlanmamış Havale / EFT satırları, tutar yakınlığına göre).</summary>
        [HttpGet("FinekraAdaylar")] public IActionResult FinekraAdaylar(int id) => Json(new { success = true, data = FinekraOrnek.Adaylar(id) });
        [HttpGet("FinekraVeri")] public IActionResult FinekraVeri(int id) { var h = FinekraOrnek.Bul(id); return Json(h == null ? new { success = false, message = "Hareket bulunamadı." } : (object)new { success = true, hareket = FinekraOrnek.Json(h), yevmiye = MuhasebeOrnek.Json(MuhasebeOrnek.Bul(h.YevmiyeNo)) }); }

        // ---------- satır fişi ("Fiş" sütunu): hareketin muhasebe fişi ----------
        /// <summary>Fiş detayı (Fiş sütunundaki numaraya tıklanınca): yevmiye başlığı ve satırları.</summary>
        [HttpGet("FisVeri")]
        public IActionResult FisVeri(string no) { var f = MuhasebeOrnek.Bul(no ?? ""); return Json(f == null ? new { success = false, message = "Fiş bulunamadı: " + no } : (object)new { success = true, yevmiye = MuhasebeOrnek.Json(f) }); }
        static readonly Dictionary<string, string> HareketFisleri = new Dictionary<string, string>(); static readonly object FisKilit = new object();
        /// <summary>Muhasebe hesap adı (Cari · Muhasebe Hesabı sütunu): hesap planından ana hesap koduna göre; grup içi 131/331 ayrıca.</summary>
        static string HesapAdi(string kod) { string k = (kod ?? "").Split('.')[0].Split('/')[0]; return MuhasebeOrnek.HesapPlani.TryGetValue(k, out var ad) ? ad : kod == "131/331" ? "Grup İçi Cari (131 / 331)" : k == "730" ? "Genel Üretim Giderleri" : ""; }
        static YevmiyeSatiri YS(string kod, decimal borc, decimal alacak, string aciklama) => new YevmiyeSatiri { HesapKodu = kod, HesapAdi = MuhasebeOrnek.HesapPlani.TryGetValue((kod ?? "").Split('.')[0].Split('/')[0], out var ad) ? ad : kod, Borc = Math.Round(borc, 2), Alacak = Math.Round(alacak, 2), Aciklama = aciklama ?? "" };
        /// <summary>
        /// Hareketin muhasebe fişi: nakit akış satırından gelen kasa çıkışı → satırın fişi (U_YevmiyeNo); elden ödenmiş kasa çıkışı → kasa tediye fişi; nakit tahsilat → kasa tahsil fişi;
        /// çek portföy girişi → çek giriş fişi (101 / 120); ciro / ibraz → plan satırının fişi ya da ciro / ibraz fişi (MuhasebeOrnek.CiroFisiTaslak); dolaşım adımı → adımda atılan fiş (kaynak + belge no ile bulunur).
        /// Plan satırları (PLAN adımı, Nakit Akış Planlama planı) ve teminat için fiş yoktur. Örnek fişler ilk istendiğinde üretilir ve hareket anahtarıyla saklanır (mükerrer üretilmez).
        /// </summary>
        static string HareketFisi(R123_HareketViewModel h, string anahtar, NakitAkisViewModel naSatir, CekKaydi k)
        {
            if (naSatir != null && !string.IsNullOrEmpty(naSatir.U_YevmiyeNo)) return naSatir.U_YevmiyeNo;
            string kaynak = h.Kaynak ?? "";
            if (kaynak == "Nakit Akış Planlama · Plan" || kaynak == "Çek Akıbeti · Plan" || kaynak == "Dolaşım Planı · Planlı Adım" || kaynak == "Çek Akıbeti · Teminat") return null;
            lock (FisKilit)
            {
                if (HareketFisleri.TryGetValue(anahtar, out var mevcut)) return mevcut;
                string dbName = CekAkibetOrnek.DbName(h.Sirket), no = null; decimal tutar = h.Borc > 0 ? h.Borc : h.Alacak;
                if (h.HesapTipi == "KASA" && tutar > 0)
                {
                    bool cikis = h.IslemYonu == "Çıkış"; string fisNo = System.Text.RegularExpressions.Regex.Match(h.Aciklama ?? "", @"(?:fiş|makbuzu)\s+([A-Z0-9-]+)").Groups[1].Value;
                    var f = MuhasebeOrnek.Olustur(dbName, (cikis ? "Kasa Tediye Fişi " : "Kasa Tahsil Fişi ") + fisNo, $"{h.KarsiHesapAdi} · {h.Aciklama}",
                        cikis ? new[] { YS(h.KarsiHesapKodu, tutar, 0, h.KarsiHesapAdi + " · " + h.Aciklama), YS(h.KasaKodu, 0, tutar, h.KasaAdi + " · elden ödeme") } : new[] { YS(h.KasaKodu, tutar, 0, h.KasaAdi + " · nakit tahsilat"), YS(h.KarsiHesapKodu, 0, tutar, h.KarsiHesapAdi) },
                        h.OnaylayanKullaniciAdi ?? "Nazlı Erdem", h.KayitTarihi.AddHours(15));
                    no = f.No;
                }
                else if (h.HesapTipi == "CEK" && k != null)
                {
                    if (kaynak == "Çek Akıbeti · Portföy Girişi")
                    { var f = MuhasebeOrnek.Olustur(dbName, $"Çek Giriş {k.No}", $"{k.No} · {k.Musteri} · {k.Banka} · vade {k.Vade:dd.MM.yyyy}", new[] { YS(h.KasaKodu, k.Tutar, 0, k.No + " portföye giriş"), YS(k.MusteriKod, 0, k.Tutar, k.Musteri) }, "Nazlı Erdem", k.PortfoyGiris.AddHours(11)); no = f.No; }
                    else if (kaynak.StartsWith("Dolaşım Planı"))
                    {
                        // adım gerçekleşirken atılan fiş: eden şirkette "Çek Ciro / Çek İbraz {belge}", alan şirkette "Çek Giriş {belge}"
                        string belge = h.IbrazBelgeNo ?? ""; bool cikis = h.IslemYonu == "Çıkış";
                        no = MuhasebeOrnek.Listele(dbName).FirstOrDefault(f => (f.Aciklama ?? "").StartsWith(k.No) && belge != "" && (cikis ? f.Kaynak == "Çek Ciro " + belge || f.Kaynak == "Çek İbraz " + belge : f.Kaynak == "Çek Giriş " + belge))?.No;
                    }
                    else if (kaynak.StartsWith("Çek Akıbeti") && k.IbrazYeri != "")
                    {
                        var plan = k.PlanDocEntry != null ? NakitAkisOrnek.Bul(k.PlanDocEntry.Value) : null;
                        if (plan != null && !string.IsNullOrEmpty(plan.U_YevmiyeNo)) no = plan.U_YevmiyeNo;
                        else if (k.IbrazTuru == "İade") { var f = MuhasebeOrnek.Olustur(dbName, $"Çek İade {k.IbrazBelgeNo}", $"{k.No} · {k.IbrazBelgeNo} · {k.Sirket} → {k.IbrazYeri}", new[] { YS(k.MusteriKod, k.Tutar, 0, "İade: " + k.IbrazYeri), YS(h.KasaKodu, 0, k.Tutar, k.No + " iade") }, "Nazlı Erdem", (k.IbrazTarihi ?? DateTime.Today).AddHours(14)); no = f.No; }
                        else { var t = MuhasebeOrnek.CiroFisiTaslak(dbName, null, k.Sirket, k.IbrazYeri, k.IbrazTuru == "Bankaya İbraz" ? "Bankaya İbraz" : "Tedarikçiye Ciro", k.IbrazBelgeNo, k.No, k.Tutar).FirstOrDefault(); var f = MuhasebeOrnek.Kaydet(t, "Nazlı Erdem", (k.IbrazTarihi ?? DateTime.Today).AddHours(14)); no = f?.No; }
                    }
                }
                if (no != null) HareketFisleri[anahtar] = no;
                return no;
            }
        }

        /// <summary>
        /// Çek Akıbeti Raporu "Fiş" sütunu: paneldeki Çek · Senet satırıyla aynı anahtar ve aynı fiş numarası — çıkmış belgede ibraz / ciro fişi, portföydeki (ya da planlı) belgede
        /// portföy giriş fişi, dolaşım geçiş satırında adımın ciro fişi. Plan satırlarının fişi yoktur (null).
        /// </summary>
        public static string CekFisNo(CekKaydi k, string sirket, CekDolasimAdim adim = null)
        {
            if (k == null) return null; var s = CekAkibetOrnek.Sirketler.FirstOrDefault(x => x.Ad == sirket); if (s.Ad == null) return null;
            string tip = k.DocEntry % 4 == 0 ? "R" : "X"; R123_HareketViewModel h;
            if (adim != null) { h = Temel(s, "CEK", k.DocEntry * 10 + 3 + adim.Sira, (adim.GercekTarih ?? k.Vade).Date, "X"); Doldur(h, k); h.Alacak = k.Tutar; h.IslemYonu = "Çıkış"; h.IbrazBelgeNo = adim.BelgeNo; h.Kaynak = "Dolaşım Planı · Gerçekleşen Adım"; }
            else if (k.IbrazYeri != "") { h = Temel(s, "CEK", k.DocEntry * 10 + 2, (k.IbrazTarihi ?? k.Vade).Date, tip); Doldur(h, k); h.Alacak = k.Tutar; h.IslemYonu = "Çıkış"; h.Kaynak = k.IbrazTuru == "Bankaya İbraz" ? "Çek Akıbeti · Bankaya İbraz" : k.IbrazTuru == "Teminat" ? "Çek Akıbeti · Teminat" : k.IbrazTuru == "İade" ? "Çek Akıbeti · İade" : k.IbrazTuru == "İptal" ? "Çek Akıbeti · İptal" : k.IbrazTuru == "Avukat" ? "Çek Akıbeti · Avukata Verildi" : k.IbrazTuru == "Elden Tahsil" ? "Çek Akıbeti · Elden Tahsil" : "Çek Akıbeti · Ciro"; }
            else if (k.Portfoyde) { h = Temel(s, "CEK", k.DocEntry * 10 + 1, k.PortfoyGiris.Date, tip); Doldur(h, k); h.Borc = k.Tutar; h.IslemYonu = "Giriş"; h.Kaynak = "Çek Akıbeti · Portföy Girişi"; }
            else return null;
            h.KasaKodu = k.Belge == "Senet" ? "121.01.001" : "101.01.001"; h.KasaAdi = k.Belge == "Senet" ? "Alınan Senetler" : "Alınan Çekler";
            return HareketFisi(h, $"{s.DbKey}|CEK|{h.IslemNo}", null, k);
        }

        // ---------- hareket üreticileri (Kasa / Banka / Çek) ----------
        static List<R123_HareketViewModel> Hareketler(List<(string Ad, string DbName, string DbKey)> sirketler, DateTime bas, DateTime bit)
        {
            var hepsi = new List<R123_HareketViewModel>();
            foreach (var s in sirketler) { hepsi.AddRange(Kasa(s, bas, bit)); hepsi.AddRange(Banka(s, bas, bit)); hepsi.AddRange(Cek(s, bas, bit)); hepsi.AddRange(Kart(s, bas, bit)); hepsi.AddRange(GrupIci(s, bas, bit)); hepsi.AddRange(TahsilatEkrani(s, bas, bit)); }
            // Takip Paneli'nde elle verilen onay / eksik işaretleri (bellek içi) üretilmiş satırların üstüne yazılır
            foreach (var h in hepsi) if (FinekraOrnek.HareketOnaylari.TryGetValue($"{h.DbKey}|{h.HesapTipi}|{h.IslemNo}", out var o)) { h.OnayDurumu = o.Durum; h.OnaylayanKullaniciAdi = o.Durum == "" ? null : o.Kullanici; h.OnayTarihi = o.Durum == "" ? (DateTime?)null : o.Tarih; if (!string.IsNullOrEmpty(o.Not)) { h.NotBasligi = o.Durum == "EKSİK" ? "Eksik / kontrol" : "Not"; h.NotIcerigi = o.Not; } }
            return hepsi;
        }
        // ---------- Kredi · Banka Kartı ve Temlik · Mahsup · Yansıtma sekmeleri: Nakit Akış Planlama satırlarından (HesapTipi KART / GRUPICI, IslemNo = DocEntry → satır fişi, nakit akış bağlantısı ve onay ortak akıştan) ----------
        /// <summary>Kredi · Banka Kartı: Nakit Akış Planlama'da kartla ödenen (ÖDENDİ) ve planlı kart satırları; Finekra'daki kart ekstresi ödemesiyle eşlenir (kart bankası, hareket tarihinden sonraki ilk ekstre).</summary>
        static IEnumerable<R123_HareketViewModel> Kart((string Ad, string DbName, string DbKey) s, DateTime bas, DateTime bit)
        {
            var ekstreler = FinekraOrnek.Listele(s.DbName, bas.AddDays(-45), bit.AddDays(45)).Where(h => h.IslemTuru == "Kredi Kartı Ekstresi").OrderBy(h => h.Tarih).ToList();
            foreach (var m in NakitAkisOrnek.Odemeler(s.DbName).Where(m => m.U_OdemeYontemi == "Kredi Kartı / Banka Kartı"))
            {
                bool odendi = m.U_Durum == "ÖDENDİ"; var t = odendi ? (m.U_OdenmeTarihi ?? m.U_PlanlananTarih) : m.U_PlanlananTarih; if (t == null || t.Value.Date < bas || t.Value.Date > bit) continue;
                var h = Temel(s, "KART", m.DocEntry, t.Value, m.U_IslemTipi == "R" ? "R" : "X");
                h.Kart = string.IsNullOrEmpty(m.U_Kart) ? "Kurumsal Kart" : m.U_Kart; h.Taksit = string.IsNullOrEmpty(m.U_Taksit) ? "Tek Çekim" : m.U_Taksit; h.EkstreDonemi = m.U_EkstreDonemi ?? "";
                h.KasaKodu = "300.01.001"; h.KasaAdi = h.Kart; h.KarsiHesapKodu = "320"; h.KarsiHesapAdi = m.U_Kurum; h.Alacak = m.U_TutarTL ?? 0; h.IslemYonu = "Çıkış";
                h.Aciklama = $"{m.U_UrunHizmet}{(string.IsNullOrEmpty(m.U_FaturaSiparisNo) ? "" : $" · {m.U_BagliBelgeTipi} {m.U_FaturaSiparisNo}")}";
                h.IslemTuruAdi = h.Taksit == "Tek Çekim" ? "Kart · Tek Çekim" : "Kart · " + h.Taksit; h.Referans = !string.IsNullOrEmpty(m.U_DekontNo) ? m.U_DekontNo : (m.U_TalimatNo ?? "");
                h.Kaynak = odendi ? "Nakit Akış Planlama · Kart Ödemesi" : "Nakit Akış Planlama · Plan"; h.KaynakDetay = $"kart ödemesi #{m.DocEntry} · {m.U_Durum} · {h.Kart} · {h.Taksit} · ekstre {h.EkstreDonemi}";
                if (!odendi) { h.OnayDurumu = null; h.OnaylayanKullaniciAdi = null; h.OnayTarihi = null; }
                if (!string.IsNullOrEmpty(m.U_ParaBirimi) && m.U_ParaBirimi != "TRY") { h.ParaBirimi = m.U_ParaBirimi; h.DovizTutar = m.U_Tutar; h.Kur = m.U_Kur; }
                // ekstre eşleşmesi: kartın bankası geçen, hareket tarihinden sonraki ilk kart ekstresi ödemesi (Finekra); yoksa ödenmiş satırda sonraki ilk ekstre
                string banka = h.Kart.Split(' ')[0].ToUpper(Tr);
                var e = ekstreler.FirstOrDefault(x => x.Tarih.Date >= t.Value.Date && (x.KarsiAd ?? "").ToUpper(Tr).Contains(banka)) ?? (odendi ? ekstreler.FirstOrDefault(x => x.Tarih.Date >= t.Value.Date) : null);
                if (e != null) { h.EkstreDurumu = "Ekstre Ödendi"; h.EkstreFnkId = e.Id; h.EkstreFnkNo = e.No; h.KaynakDetay += $" · ekstre ödemesi {e.No} {e.Tarih:dd.MM.yyyy}"; } else h.EkstreDurumu = odendi ? "Ekstre Bekleniyor" : "Plan";
                yield return h;
            }
        }
        /// <summary>Temlik · Mahsup · Yansıtma: ödeyen şirket ≠ fatura sahibi olan Nakit Akış Planlama satırları (otomatik grup içi Mahsup / Temlik belgesi, Data/GrupIciBelgeOrnek.cs) ve yöntemi Mahsup / Temlik / Yansıtma olan satırlar (bağlı modül kaydı). Şirket = ödeyen (satırın şirketi).</summary>
        static IEnumerable<R123_HareketViewModel> GrupIci((string Ad, string DbName, string DbKey) s, DateTime bas, DateTime bit)
        {
            foreach (var m in NakitAkisOrnek.Odemeler(s.DbName))
            {
                bool farkli = !string.IsNullOrEmpty(m.U_FaturaSahibi) && !string.IsNullOrEmpty(m.U_OdeyenSirket) && m.U_FaturaSahibi != m.U_OdeyenSirket, modul = m.U_OdemeYontemi == "Mahsup" || m.U_OdemeYontemi == "Temlik" || m.U_OdemeYontemi == "Yansıtma";
                if (!farkli && !modul && string.IsNullOrEmpty(m.U_GrupIciNo)) continue;
                bool odendi = m.U_Durum == "ÖDENDİ"; var t = odendi ? (m.U_OdenmeTarihi ?? m.U_PlanlananTarih) : m.U_PlanlananTarih; if (t == null || t.Value.Date < bas || t.Value.Date > bit) continue;
                var b = GrupIciBelgeOrnek.BulSatir(m.DocEntry);
                var h = Temel(s, "GRUPICI", m.DocEntry, t.Value, m.U_IslemTipi == "R" ? "R" : "X");
                h.FaturaSahibi = string.IsNullOrEmpty(m.U_FaturaSahibi) ? s.Ad : m.U_FaturaSahibi; h.Odeyen = string.IsNullOrEmpty(m.U_OdeyenSirket) ? s.Ad : m.U_OdeyenSirket;
                string tur = modul ? m.U_OdemeYontemi : (b?.Tur ?? (string.IsNullOrEmpty(m.U_GrupIciTur) ? "Mahsup" : m.U_GrupIciTur));
                h.GrupTur = tur; h.IslemTuruAdi = modul ? tur + " Ödemesi" : "Adına Ödeme · " + tur;
                h.KasaKodu = "131/331"; h.KasaAdi = "Grup İçi Cari"; h.KarsiHesapKodu = "320"; h.KarsiHesapAdi = m.U_Kurum; h.Alacak = m.U_TutarTL ?? 0; h.IslemYonu = "Çıkış"; h.Aciklama = m.U_UrunHizmet ?? "";
                h.GrupKayitNo = modul ? ((tur == "Mahsup" ? m.U_MahsupFisNo : tur == "Temlik" ? m.U_TemlikNo : m.U_YansitmaNo) ?? "") : "";
                h.GrupKayitLink = h.GrupKayitNo == "" ? "" : (tur == "Mahsup" ? "/GrupIci/Mahsup?no=" : tur == "Temlik" ? "/GrupIci/Temlik?no=" : "/GrupIci/Yansitma?no=") + Uri.EscapeDataString(h.GrupKayitNo);
                if (b != null) { h.GrupBelgeNo = b.No; h.GrupBelgeDurum = b.Durum; h.GrupSekil = string.IsNullOrEmpty(b.MahsupSekli) ? GrupIciBelgeOrnek.Sekil(b) : b.MahsupSekli; h.GrupBelgeLink = "/Rapor79/GrupIciBelge?no=" + Uri.EscapeDataString(b.No); h.FaturaSahibiFisNo = b.FaturaSahibiFisNo ?? ""; h.OdeyenFisNo = b.OdeyenFisNo ?? ""; }
                h.GrupKontrol = modul ? (h.GrupKayitNo == "" ? "Kayıt Bağlı Değil" : "Kayıt Bağlı") : b == null ? "Belge Yok" : b.Durum == "Muhasebeleşti" ? "Muhasebeleşti" : b.Durum == "İptal" ? "Belge İptal" : "Belge Hazır";
                h.Referans = modul ? h.GrupKayitNo : (b?.No ?? m.U_GrupIciNo ?? "");
                h.Kaynak = modul ? $"{tur} Modülü" : "Nakit Akış Planlama · Adına Ödeme";
                h.KaynakDetay = modul ? $"{m.U_OdemeYontemi} ödemesi #{m.DocEntry} · {m.U_Durum}{(h.GrupKayitNo == "" ? " · kayıt bağlı değil" : " · kayıt " + h.GrupKayitNo)}" : $"ödeme #{m.DocEntry} · {m.U_Durum} · {h.Odeyen}, {h.FaturaSahibi} adına ödüyor{(b == null ? " · grup içi belge yok" : $" · {b.No} {b.Durum}")}";
                if (!odendi) { h.OnayDurumu = null; h.OnaylayanKullaniciAdi = null; h.OnayTarihi = null; }
                if (!string.IsNullOrEmpty(m.U_ParaBirimi) && m.U_ParaBirimi != "TRY") { h.ParaBirimi = m.U_ParaBirimi; h.DovizTutar = m.U_Tutar; h.Kur = m.U_Kur; }
                yield return h;
            }
        }
        /// <summary>
        /// TAHSİLAT EKRANI entegrasyonu (Rapor117 / Data/TahsilatOrnek.cs): kaydedilen müşteri tahsilatları şirketine göre panele düşer — Havale / EFT ve Kredi Kartı → Banka sekmesi (giriş),
        /// Nakit → Kasa (giriş), Çek / Senet → Çek · Senet (portföye giriş). Satır kaynağı "Tahsilat Ekranı · Bakiyeden / Fatura Bazlı", referans tahsilat no; dövizli tahsilatta döviz tutarı ve kur.
        /// </summary>
        static IEnumerable<R123_HareketViewModel> TahsilatEkrani((string Ad, string DbName, string DbKey) s, DateTime bas, DateTime bit)
        {
            int i = 0;
            // Ödeme ekranı (Yapılan Ödemeler › Yeni Ödeme, ÖD-…) satırları aynı yoldan ÇIKIŞ olarak düşer: Havale / Kart → Banka, Nakit → Kasa, Çek / Senet → Çek · Senet (verilen çek / borç senedi)
            foreach (var t in TahsilatOrnek.Tahsilatlar.Concat(TahsilatOrnek.Odemeler).Where(t => t.Islendi && t.Sirket == s.Ad && t.Tarih >= bas && t.Tarih <= bit).OrderBy(t => t.Tarih))
                foreach (var sat in t.Satirlar)
                {
                    i++; bool od = t.Odeme, banka = sat.Yontem == "Havale / EFT" || sat.Yontem == "Kredi Kartı", kasa = sat.Yontem == "Nakit"; var dag = t.Dagitim.Where(d => d.OdemeSira == sat.Sira).ToList(); decimal avans = Math.Round(sat.Tutar - dag.Sum(d => d.Tutar), 2);
                    var h = Temel(s, banka ? "BANKA" : kasa ? "KASA" : "CEK", (od ? 98000 : 97000) + i, sat.Vadeli ? t.Tarih : sat.Tarih, t.IslemTipi);
                    h.KasaKodu = banka ? "102.01.001" : kasa ? "100.01.001" : od ? (sat.Yontem == "Senet" ? "321.01.001" : "103.01.001") : (sat.Yontem == "Senet" ? "121.01.001" : "101.01.001");
                    h.KasaAdi = banka ? (string.IsNullOrEmpty(sat.Banka) ? "Ziraat Bankası" : sat.Banka) : kasa ? "Merkez Kasa" : od ? (sat.Yontem == "Senet" ? "Borç Senetleri" : "Verilen Çekler") : (sat.Yontem == "Senet" ? "Alınan Senetler" : "Alınan Çekler");
                    h.KarsiHesapKodu = t.CariKodu; h.KarsiHesapAdi = t.CariAd; if (od) { h.Alacak = sat.TutarTl; h.IslemYonu = "Çıkış"; } else { h.Borc = sat.TutarTl; h.IslemYonu = "Giriş"; }
                    if (!TahsilatOrnek.TlMi(t.ParaBirimi)) { h.ParaBirimi = t.ParaBirimi; h.DovizTutar = sat.Tutar; h.Kur = sat.Kur; }
                    h.Aciklama = $"{(od ? "Tedarikçi ödemesi" : "Müşteri tahsilatı")} · {sat.Yontem}{(string.IsNullOrEmpty(sat.Banka) ? "" : " · " + sat.Banka)} · {(t.Mod == "Manuel" ? "manuel fatura seçimi" : "otomatik (FIFO)")}{(dag.Count > 0 ? " · " + string.Join(", ", dag.Select(d => d.BelgeNo).Distinct()) : "")}{(avans > 0.005m ? $" · avans {avans.ToString("N2", Tr)} {t.ParaBirimi}" : "")}{(dag.Sum(d => d.VadeFarki) > 0 ? $" · vade farkı {dag.Sum(d => d.VadeFarki).ToString("N0", Tr)} ₺" : "")}{(dag.Sum(d => d.KurFarki) != 0 ? $" · kur farkı {dag.Sum(d => d.KurFarki).ToString("N0", Tr)} ₺" : "")}";
                    h.Kaynak = (od ? "Ödeme Ekranı · " : "Tahsilat Ekranı · ") + (t.Mod == "Manuel" ? "Manuel" : "Otomatik"); h.KaynakDetay = $"{t.No}/{sat.Sira} · {sat.Yontem} · {t.IslemeAlan} {t.IslemeZamani:dd.MM.yyyy HH:mm}" + (sat.NakitAkisDocEntry != null ? $" · Nakit Akış Planlama #{sat.NakitAkisDocEntry} (ÖDENDİ)" : "") + (string.IsNullOrEmpty(t.KurFarkiFaturaNo) ? "" : $" · {t.KurFarkiFaturaNo}") + (string.IsNullOrEmpty(t.VadeFarkiFaturaNo) ? "" : $" · {t.VadeFarkiFaturaNo}");
                    h.Referans = t.No; h.IslemTuruAdi = od ? (kasa ? "Nakit Ödeme" : banka ? "Tedarikçi Ödemesi" : sat.Yontem + " Çıkışı") : (kasa ? "Nakit Tahsilat" : banka ? "Müşteri Tahsilatı" : sat.Yontem + " Girişi"); h.OnaylayanKullaniciAdi = t.IslemeAlan; h.OnayTarihi = t.IslemeZamani;
                    if (!banka && !kasa) { h.CekVadeTarihi = sat.Tarih; h.CekNumarasi = string.IsNullOrEmpty(sat.BelgeNo) ? t.No : sat.BelgeNo; h.CekBelge = sat.Yontem; h.PlanKontrol = "—"; if (od) { h.IbrazYeri = t.CariAd; h.IbrazTuru = "Verilen " + sat.Yontem; h.IbrazTarihi = t.Tarih; h.IbrazBelgeNo = sat.BelgeNo; } }
                    yield return h;
                }
        }
        /// <summary>Elden ödenen örnek kasa masrafları (nakit akışta karşılığı yok): açıklama, alıcı, muhasebe hesabı.</summary>
        static readonly (string aciklama, string alici, string hesap)[] KasaMasraflari =
        {
            ("Kurye / kargo ödemesi", "Yurtiçi Kargo", "770.01.004"), ("Ofis sarf malzemesi", "Ofis Market Kırtasiye", "770.01.002"), ("Misafir ağırlama · yemek", "Lezzet Lokantası", "770.01.007"),
            ("Noter harcı · vekâletname", "Kadıköy 3. Noterliği", "770.01.009"), ("Araç yakıtı · elden", "Shell Bostancı", "770.01.005"), ("Temizlik malzemesi", "Temiz İş Temizlik Ltd.", "770.01.002"), ("Servis bakım · küçük onarım", "Usta Teknik Servis", "730.01.003")
        };
        static R123_HareketViewModel Temel((string Ad, string DbName, string DbKey) s, string hesapTipi, int islemNo, DateTime tarih, string islemTipi) => new R123_HareketViewModel { DbKey = s.DbKey, Sirket = s.Ad, IslemNo = islemNo, KayitTarihi = tarih, HesapTipi = hesapTipi, IslemTipi = islemTipi, ParaBirimi = "TRY", OnayDurumu = "ONAYLANDI", OnaylayanKullaniciAdi = "Nazlı Erdem", OnayTarihi = tarih.AddDays(1) };
        /// <summary>Kasa: ödenen Nakit satırları (çıkış) + örnek müşteri nakit tahsilatları (giriş) + elden ödenmiş, nakit akışta karşılığı olmayan örnek masraf çıkışları (Takip Paneli'nden "Nakit Akışa Ekle" ile eşlenir).</summary>
        static IEnumerable<R123_HareketViewModel> Kasa((string Ad, string DbName, string DbKey) s, DateTime bas, DateTime bit)
        {
            // panelden "Nakit Akışa Ekle" ile açılıp kasa hareketiyle eşlenen satırlar burada ikinci kez üretilmez (eşleşen hareket satırı "Var" gösterir)
            var eslenen = new HashSet<int>(FinekraOrnek.KasaEslesmeleri.Values.Where(v => v.dbName == s.DbName).Select(v => v.docEntry));
            foreach (var m in NakitAkisOrnek.Odemeler(s.DbName).Where(m => m.U_OdemeYontemi == "Nakit" && m.U_Durum == "ÖDENDİ" && m.U_OdenmeTarihi >= bas && m.U_OdenmeTarihi <= bit && !eslenen.Contains(m.DocEntry)))
            { var h = Temel(s, "KASA", m.DocEntry, m.U_OdenmeTarihi.Value, m.U_IslemTipi == "R" ? "R" : "X"); h.KasaKodu = "100.01.001"; h.KasaAdi = m.U_Kasa; h.KarsiHesapKodu = "320"; h.KarsiHesapAdi = m.U_Kurum; h.Alacak = m.U_OdenenTutar ?? m.U_TutarTL ?? 0; h.IslemYonu = "Çıkış"; h.Aciklama = $"{m.U_UrunHizmet} · makbuz {m.U_MakbuzNo} · teslim alan {m.U_TeslimAlan}"; h.Kaynak = "Nakit Akış Planlama"; h.KaynakDetay = $"nakit ödeme #{m.DocEntry} · ÖDENDİ · makbuz {m.U_MakbuzNo}"; h.Referans = m.U_MakbuzNo ?? ""; h.IslemTuruAdi = "Nakit Ödeme";
                // dövizli ödeme: tutar TL karşılığı, döviz tutarı ve kur ayrıca (hücrede alt satır)
                if (!string.IsNullOrEmpty(m.U_ParaBirimi) && m.U_ParaBirimi != "TRY") { h.ParaBirimi = m.U_ParaBirimi; h.DovizTutar = m.U_Tutar; h.Kur = m.U_Kur; h.Alacak = m.U_TutarTL ?? h.Alacak; }
                yield return h; }
            // elden ödenmiş masraflar: kasadan çıkmış ama Nakit Akış Planlama'da satırı yok → sütunda "Yok" + "Nakit Akışa Ekle" (IslemNo 93000+: nakit akış ödemesi değil)
            if (CekAkibetOrnek.OrneksizSirketler.Contains(s.Ad)) yield break; /* 8 Ara 2026'da eklenen şirketlerde örnek hareket üretilmez */
            var rndM = new Random(Seed("kasa-masraf|" + s.DbName)); decimal olcekM = ButceOrnek.Olcek.TryGetValue(s.Ad, out var om) ? om : 0.3m;
            for (int i = 0; i < 3 + (int)(4 * olcekM); i++)
            {
                var t = DateTime.Today.AddDays(-rndM.Next(0, 40)); int j = rndM.Next(KasaMasraflari.Length); decimal tutar = rndM.Next(6, 90) * 250m; int fis = rndM.Next(1000, 9999); if (t < bas || t > bit) continue;
                var h = Temel(s, "KASA", 93000 + i + Math.Abs(Seed(s.DbName)) % 1000, t, "X"); h.KasaKodu = "100.01.001"; h.KasaAdi = "Merkez Kasa"; h.KarsiHesapKodu = KasaMasraflari[j].hesap; h.KarsiHesapAdi = KasaMasraflari[j].alici; h.Alacak = tutar; h.IslemYonu = "Çıkış"; h.Aciklama = $"{KasaMasraflari[j].aciklama} · elden ödendi · fiş {fis}"; h.OnaylayanKullaniciAdi = "Berk Berberoğlu"; h.Kaynak = "Kasa Fişi · Elden Ödeme"; h.KaynakDetay = $"SAP kasa tediye fişi {fis} · nakit akış satırı açılmadan ödendi"; h.Referans = $"Fiş {fis}"; h.IslemTuruAdi = "Elden Ödeme";
                yield return h;
            }
            if (CekAkibetOrnek.OrneksizSirketler.Contains(s.Ad)) yield break; /* 8 Ara 2026'da eklenen şirketlerde örnek hareket üretilmez */ var rnd = new Random(Seed("kasa|" + s.DbName)); var musteriler = CariKartOrnek.Kartlar.Where(k => k.KartTipi == "Müşteri" && k.Sirket == s.Ad).ToList(); if (musteriler.Count == 0) musteriler = CariKartOrnek.Kartlar.Where(k => k.KartTipi == "Müşteri").ToList();
            decimal olcek = ButceOrnek.Olcek.TryGetValue(s.Ad, out var o) ? o : 0.3m;
            for (int i = 0; i < 8 + (int)(10 * olcek); i++)
            {
                var t = DateTime.Today.AddDays(-rnd.Next(0, 60)); if (t < bas || t > bit) continue; var mu = musteriler[rnd.Next(musteriler.Count)];
                // 90000+: nakit akış ödemesi değil (Math.Abs: negatif tohum numarayı 90000 altına düşürmesin)
                var h = Temel(s, "KASA", 90000 + i + Math.Abs(Seed(s.DbName)) % 1000, t, rnd.NextDouble() < 0.75 ? "X" : "R"); h.KasaKodu = "100.01.001"; h.KasaAdi = "Merkez Kasa"; h.KarsiHesapKodu = mu.Kod; h.KarsiHesapAdi = mu.KisaAd; h.Borc = rnd.Next(5, 120) * 1000m; h.IslemYonu = "Giriş"; string tm = "TM-" + rnd.Next(10000, 99999); h.Aciklama = "Nakit tahsilat · tahsilat makbuzu " + tm; h.Kaynak = "Kasa Fişi · Tahsilat"; h.KaynakDetay = $"SAP kasa tahsil fişi · makbuz {tm} · müşteri carisi {mu.Kod}"; h.Referans = tm; h.IslemTuruAdi = "Nakit Tahsilat";
                // dövizli tahsilat örneği (ihracat müşterisi): döviz tutarı × kur = TL; hücrede TL üstte, döviz · kur altta
                if (rnd.NextDouble() < 0.2) { string pb = rnd.NextDouble() < 0.6 ? "EUR" : "USD"; decimal kur = NakitAkisOrnek.Kurlar.TryGetValue(pb, out var kk) ? kk : 1m; h.ParaBirimi = pb; h.DovizTutar = rnd.Next(2, 40) * 500m; h.Kur = kur; h.Borc = Math.Round(h.DovizTutar.Value * kur, 2); h.Aciklama += $" · {h.DovizTutar.Value.ToString("N2", Tr)} {pb}"; }
                if (rnd.NextDouble() < 0.15) { h.OnayDurumu = ""; h.OnaylayanKullaniciAdi = null; h.OnayTarihi = null; } yield return h;
            }
        }
        /// <summary>Banka: ödenen Havale / EFT satırları (çıkış), tahsil edilen çekler (giriş) ve örnek müşteri havaleleri (giriş).</summary>
        static IEnumerable<R123_HareketViewModel> Banka((string Ad, string DbName, string DbKey) s, DateTime bas, DateTime bit)
        {
            foreach (var m in NakitAkisOrnek.Odemeler(s.DbName).Where(m => m.U_OdemeYontemi == "Havale / EFT" && m.U_Durum == "ÖDENDİ" && m.U_OdenmeTarihi >= bas && m.U_OdenmeTarihi <= bit))
            { var h = Temel(s, "BANKA", m.DocEntry, m.U_OdenmeTarihi.Value, m.U_IslemTipi == "R" ? "R" : "X"); var banka = (m.U_BankaHesabi ?? "Ziraat Bankası").Split(" · ")[0]; h.KasaKodu = "102.01." + (Array.IndexOf(NakitAkisOrnek.BankaHesaplari, m.U_BankaHesabi) + 1).ToString("000"); h.KasaAdi = banka; h.KarsiHesapKodu = "320"; h.KarsiHesapAdi = m.U_Kurum; h.Alacak = m.U_OdenenTutar.HasValue && (m.U_OdenenTutarPB ?? "TRY") == "TRY" ? m.U_OdenenTutar.Value : m.U_TutarTL ?? 0; h.ParaBirimi = "TRY"; h.IslemYonu = "Çıkış"; h.Aciklama = $"{m.U_UrunHizmet} · {m.U_FaturaSiparisNo} · dekont {m.U_DekontNo} · alıcı IBAN {m.U_AliciIban}"; h.Kaynak = "Nakit Akış Planlama"; h.KaynakDetay = $"havale #{m.DocEntry} · ÖDENDİ · dekont {m.U_DekontNo}"; if (m.DekontListesi.Count == 0 && m.DocEntry % 7 == 0) { h.OnayDurumu = ""; h.OnaylayanKullaniciAdi = null; h.OnayTarihi = null; } yield return h; }
            foreach (var k in CekAkibetOrnek.Kayitlar.Where(k => k.Sirket == s.Ad && k.IslemTuru == "Bankadan Tahsil Edildi" && k.Vade >= bas && k.Vade <= bit))
            { var h = Temel(s, "BANKA", k.DocEntry * 10 + 3, k.Vade, k.DocEntry % 4 == 0 ? "R" : "X"); h.KasaKodu = k.IbrazYeri == "Halk Bankası" ? "102.01.002" : "102.01.001"; h.KasaAdi = k.IbrazYeri; h.KarsiHesapKodu = k.MusteriKod; h.KarsiHesapAdi = k.Musteri; h.Borc = k.Tutar; h.IslemYonu = "Giriş"; h.Aciklama = $"{k.Belge} tahsilatı {k.No} · tahsilat {k.TahsilatBelgeNo}"; h.CekNumarasi = k.No; h.CekVadeTarihi = k.Vade; h.Kaynak = "Çek Akıbeti · Bankadan Tahsil"; h.KaynakDetay = $"{k.No} · tahsilat {k.TahsilatBelgeNo}"; yield return h; }
            if (CekAkibetOrnek.OrneksizSirketler.Contains(s.Ad)) yield break; /* 8 Ara 2026'da eklenen şirketlerde örnek hareket üretilmez */ var rnd = new Random(Seed("banka|" + s.DbName)); var musteriler = CariKartOrnek.Kartlar.Where(k => k.KartTipi == "Müşteri" && k.Sirket == s.Ad).ToList(); if (musteriler.Count == 0) musteriler = CariKartOrnek.Kartlar.Where(k => k.KartTipi == "Müşteri").ToList();
            decimal olcek = ButceOrnek.Olcek.TryGetValue(s.Ad, out var o) ? o : 0.3m;
            for (int i = 0; i < 10 + (int)(14 * olcek); i++)
            {
                var t = DateTime.Today.AddDays(-rnd.Next(0, 60)); if (t < bas || t > bit) continue; var mu = musteriler[rnd.Next(musteriler.Count)];
                var h = Temel(s, "BANKA", 95000 + i + Math.Abs(Seed(s.DbName)) % 1000, t, rnd.NextDouble() < 0.75 ? "X" : "R"); int b = rnd.Next(2); h.KasaKodu = "102.01.00" + (b + 1); h.KasaAdi = b == 0 ? "Ziraat Bankası" : "Halk Bankası"; h.KarsiHesapKodu = mu.Kod; h.KarsiHesapAdi = mu.KisaAd; h.Borc = rnd.Next(20, 900) * 1000m; h.IslemYonu = "Giriş"; h.Aciklama = "Müşteri havalesi · " + mu.KisaAd + " fatura ödemesi"; h.Kaynak = "Banka Hareketi · Tahsilat"; h.KaynakDetay = $"müşteri havalesi · cari {mu.Kod}"; if (rnd.NextDouble() < 0.12) { h.OnayDurumu = ""; h.OnaylayanKullaniciAdi = null; h.OnayTarihi = null; } yield return h;
            }
        }
        /// <summary>Çek: portföye giriş (giriş) ve ibraz / ciro (çıkış) hareketleri; her satırda plan ↔ ibraz kontrolü. Planı, girişi ya da çıkışı aralıkta olan belgeler listelenir.
        /// Grup içi dolaşım (Nakit Akış Planlama › Dolaşım Planı): gerçekleşen her adım eden şirkette çıkış, alan şirkette giriş satırı; planlı (gerçekleşmemiş) adımlar onay bekleyen "PLAN" satırı.</summary>
        static IEnumerable<R123_HareketViewModel> Cek((string Ad, string DbName, string DbKey) s, DateTime bas, DateTime bit)
        {
            foreach (var h in CekAkibetOrnek.Hareketler.Where(h => (h.Eden == s.Ad || h.Alan == s.Ad) && h.Tarih.Date >= bas && h.Tarih.Date <= bit))
            {
                var k = CekAkibetOrnek.Bul(h.CekDocEntry); if (k == null) continue; bool cikis = h.Eden == s.Ad;
                var r = Temel(s, "CEK", h.CekDocEntry * 10 + 3 + h.AdimSira, h.Tarih.Date, "X"); Doldur(r, k);
                r.KasaKodu = k.Belge == "Senet" ? "121.01.001" : "101.01.001"; r.KasaAdi = k.Belge == "Senet" ? "Alınan Senetler" : "Alınan Çekler"; r.KarsiHesapKodu = h.Tur == "Grup İçi Ciro" ? "131/331" : h.Tur == "Bankaya İbraz" ? "102.01" : "320"; r.KarsiHesapAdi = cikis ? h.Alan : h.Eden;
                if (cikis) r.Alacak = h.Tutar; else r.Borc = h.Tutar; r.IslemYonu = cikis ? "Çıkış" : "Giriş"; r.ParaBirimi = "TRY";
                r.Aciklama = $"{h.Tur} · {h.Eden} → {h.Alan} · {h.BelgeNo} · dolaşım adımı {h.AdimSira}/{h.AdimToplam}" + (k.Dolasim.Count > 0 ? $" · plan: {k.DolasimOzeti}" : ""); r.IbrazYeri = h.Alan; r.IbrazTuru = h.Tur; r.IbrazTarihi = h.Tarih; r.IbrazBelgeNo = h.BelgeNo; r.PlanKontrol = "Uyumlu"; r.OnaylayanKullaniciAdi = h.Kullanici;
                r.Kaynak = "Dolaşım Planı · Gerçekleşen Adım"; r.KaynakDetay = $"{h.Tur} · {h.BelgeNo} · adım {h.AdimSira}/{h.AdimToplam} · {h.Kullanici}"; r.Referans = h.BelgeNo; r.IslemTuruAdi = h.Tur;
                yield return r;
            }
            foreach (var k in CekAkibetOrnek.Kayitlar.Where(k => k.Dolasim.Count > 0))
                foreach (var a in k.Dolasim.Where(a => a.Durum == "Planlandı" && (a.Eden == s.Ad || a.Alan == s.Ad) && a.PlanTarih >= bas && a.PlanTarih <= bit))
                {
                    bool cikis = a.Eden == s.Ad; var r = Temel(s, "CEK", k.DocEntry * 10 + 5 + a.Sira, a.PlanTarih, "X"); Doldur(r, k);
                    r.KasaKodu = k.Belge == "Senet" ? "121.01.001" : "101.01.001"; r.KasaAdi = k.Belge == "Senet" ? "Alınan Senetler" : "Alınan Çekler"; r.KarsiHesapKodu = a.Tur == "Grup İçi Ciro" ? "131/331" : a.Tur == "Bankaya İbraz" ? "102.01" : "320"; r.KarsiHesapAdi = cikis ? a.Alan : a.Eden;
                    if (cikis) r.Alacak = k.Tutar; else r.Borc = k.Tutar; r.IslemYonu = cikis ? "Çıkış" : "Giriş"; r.ParaBirimi = "TRY"; r.OnayDurumu = ""; r.OnaylayanKullaniciAdi = null; r.OnayTarihi = null;
                    r.Aciklama = $"PLAN · {a.Tur} · {a.Eden} → {a.Alan} · adım {a.Sira}/{k.Dolasim.Count} · {a.Not}"; r.PlanKontrol = "İbraz Bekliyor"; r.IbrazYeri = ""; r.IbrazTuru = ""; r.IbrazBelgeNo = "";
                    r.Kaynak = "Dolaşım Planı · Planlı Adım"; r.KaynakDetay = $"{a.Tur} · adım {a.Sira}/{k.Dolasim.Count} · plan {a.PlanTarih:dd.MM.yyyy}" + (k.PlanDocEntry != null ? $" · Nakit Akış Planlama #{k.PlanDocEntry}" : ""); r.Referans = $"Plan adım {a.Sira}"; r.IslemTuruAdi = "Plan Adımı";
                    yield return r;
                }
            foreach (var k in CekAkibetOrnek.Kayitlar.Where(k => k.Sirket == s.Ad))
            {
                bool girisAralikta = k.PortfoyGiris >= bas && k.PortfoyGiris <= bit, planAralikta = k.PlanlamaTarihi != null && k.PlanlamaTarihi.Value.Date >= bas && k.PlanlamaTarihi.Value.Date <= bit, ibrazAralikta = k.IbrazTarihi != null && k.IbrazTarihi.Value.Date >= bas && k.IbrazTarihi.Value.Date <= bit;
                if (!girisAralikta && !planAralikta && !ibrazAralikta) continue;
                string tip = k.DocEntry % 4 == 0 ? "R" : "X";
                if (girisAralikta || (planAralikta && !ibrazAralikta))
                {
                    var g = Temel(s, "CEK", k.DocEntry * 10 + 1, girisAralikta ? k.PortfoyGiris : k.PlanlamaTarihi.Value.Date, tip); Doldur(g, k);
                    g.KasaKodu = k.Belge == "Senet" ? "121.01.001" : "101.01.001"; g.KasaAdi = k.Belge == "Senet" ? "Alınan Senetler" : "Alınan Çekler"; g.KarsiHesapKodu = k.MusteriKod; g.KarsiHesapAdi = k.Musteri; g.Borc = k.Tutar; g.IslemYonu = "Giriş";
                    g.Aciklama = (girisAralikta ? "Portföye giriş" : "Nakit Akış Planlama planı") + $" · {k.Belge} {k.No}" + (k.IslemTuru == "Planlandı" ? $" · PLANLANDI → {k.PlanlananTedarikci}" : "");
                    // kaynak: portföye giriş Çek Akıbeti kaydından; yalnız planı aralıkta olan belge Nakit Akış Planlama plan satırından (plan satırı yoksa Çek Akıbeti'nden planlandı)
                    if (girisAralikta) { g.Kaynak = "Çek Akıbeti · Portföy Girişi"; g.KaynakDetay = $"{k.Musteri} · giriş {k.PortfoyGiris:dd.MM.yyyy} · {k.Banka}"; }
                    else if (k.PlanDocEntry != null) { g.Kaynak = "Nakit Akış Planlama · Plan"; g.KaynakDetay = $"#{k.PlanDocEntry} · {k.PlanlananTedarikci} · {k.PlanlamaTarihi:dd.MM.yyyy}" + (k.Planlayan != "" ? " · " + k.Planlayan : ""); }
                    else { g.Kaynak = "Çek Akıbeti · Plan"; g.KaynakDetay = $"{k.PlanlananTedarikci} · {k.PlanlamaTarihi:dd.MM.yyyy} · nakit akış satırı yok"; }
                    g.Referans = girisAralikta ? $"Akıbet #{k.DocEntry}" : k.PlanDocEntry != null ? $"Nakit Akış #{k.PlanDocEntry}" : $"Akıbet #{k.DocEntry}"; g.IslemTuruAdi = girisAralikta ? "Portföye Giriş" : "Plan";
                    if (k.Kontrol == "Farklı") { g.OnayDurumu = "EKSİK"; g.NotBasligi = "Plana aykırı çıkış"; g.NotIcerigi = $"Plan: {k.PlanlananTedarikci} · Çıkış: {k.IbrazYeri}"; g.OnaylayanKullaniciAdi = null; g.OnayTarihi = null; }
                    yield return g;
                }
                if (ibrazAralikta)
                {
                    var c = Temel(s, "CEK", k.DocEntry * 10 + 2, k.IbrazTarihi.Value.Date, tip); Doldur(c, k);
                    c.KasaKodu = k.Belge == "Senet" ? "121.01.001" : "101.01.001"; c.KasaAdi = k.Belge == "Senet" ? "Alınan Senetler" : "Alınan Çekler"; c.KarsiHesapKodu = k.IbrazTuru == "Ciro" ? "320" : "102.01"; c.KarsiHesapAdi = k.IbrazYeri; c.Alacak = k.Tutar; c.IslemYonu = "Çıkış";
                    c.Aciklama = $"{k.IbrazTuru} · {k.IslemTuru} · belge {k.IbrazBelgeNo}" + (k.TahsilatBelgeNo != "" ? $" · tahsilat {k.TahsilatBelgeNo}" : "") + (k.Kontrol == "Farklı" ? " · PLANA AYKIRI" : "");
                    c.Kaynak = k.IbrazTuru == "Bankaya İbraz" ? "Çek Akıbeti · Bankaya İbraz" : k.IbrazTuru == "Teminat" ? "Çek Akıbeti · Teminat" : k.IbrazTuru == "İade" ? "Çek Akıbeti · İade" : "Çek Akıbeti · Ciro";
                    c.KaynakDetay = $"{k.IbrazBelgeNo} · {k.IbrazTarihi:dd.MM.yyyy} · {k.IslemTuru}" + (k.PlanDocEntry != null ? $" · plan Nakit Akış Planlama #{k.PlanDocEntry}" : k.Kontrol == "Plansız İbraz" ? " · plansız" : "");
                    c.Referans = k.IbrazBelgeNo; c.IslemTuruAdi = k.IbrazTuru == "Ciro" ? "Tedarikçiye Ciro" : k.IbrazTuru;
                    if (k.Kontrol == "Farklı") { c.OnayDurumu = "EKSİK"; c.NotBasligi = "Plana aykırı çıkış"; c.NotIcerigi = $"Nakit Akış Planlama planı {k.PlanlananTedarikci} iken {k.IbrazYeri} yerine çıktı"; c.OnaylayanKullaniciAdi = null; c.OnayTarihi = null; }
                    else if (k.Kontrol == "Plansız İbraz" && k.IbrazTuru == "Ciro") { c.OnayDurumu = ""; c.OnaylayanKullaniciAdi = null; c.OnayTarihi = null; }
                    yield return c;
                }
            }
        }
        static void Doldur(R123_HareketViewModel h, CekKaydi k)
        {
            h.CekNumarasi = k.No; h.CekVadeTarihi = k.Vade; h.CekDocEntry = k.DocEntry; h.CekBelge = k.Belge; h.PlanlananTedarikci = k.PlanlananTedarikci; h.PlanlamaTarihi = k.PlanlamaTarihi;
            h.PlanKaynak = k.PlanlananTedarikci == "" ? "" : (k.PlanDocEntry != null ? $"Nakit Akış Planlama #{k.PlanDocEntry}" : "Çek Akıbeti") + (k.Planlayan != "" ? " · " + k.Planlayan : "");
            h.IbrazYeri = k.IbrazYeri; h.IbrazTuru = k.IbrazTuru; h.IbrazTarihi = k.IbrazTarihi; h.IbrazBelgeNo = k.IbrazBelgeNo; h.PlanKontrol = k.Kontrol;
        }

        // ---------- eski görünümün uçları (bellek içi örnek) ----------
        [HttpPost("SetOnayDurumu")] public IActionResult SetOnayDurumu([FromBody] R123_OnayPostModel model) { if (model != null) FinekraOrnek.HareketOnayla($"{model.DbKey}|{model.HesapTipi}|{model.IslemNo}", model.Durum ?? "", model.NotIcerigi, Kullanici); return Json(new { success = true, message = $"Kayıt {model?.IslemNo} için durum {model?.Durum} kaydedildi." }); }
        [HttpPost("SilManuelKayit")] public IActionResult SilManuelKayit([FromBody] R123_OnayPostModel model) => Json(new { success = true, message = "Kayıt kaldırıldı (ön yüz örneği)." });
        [HttpPost("CreateYevmiye")] public IActionResult CreateYevmiye([FromForm] R123_YevmiyePostModel model) { TempData["Success"] = "Yevmiye fişi oluşturuldu (ön yüz örneği)."; return RedirectToAction("Eski"); }
        [HttpGet("GenerateDekont/{dbKey}/{transId}")]
        public IActionResult GenerateDekont(string dbKey, int transId, string type) { OrnekDoldurucu.Hazirla(this); return PartialView("DekontView", new R123_DekontViewModel { IslemTarihi = DateTime.Today, Aciklama = "Ön yüz örneği dekontu · işlem " + transId, ParaBirimi = "TRY", Tutar = 125_000m, KarsiHesapKodu = "320.001", KarsiHesapAdi = "Öztürk Plastik", IslemTipi = type ?? "X" }); }
        [HttpGet("DekontIndir/{id}")] public IActionResult DekontIndir(string id, [FromQuery] string dbKey) => Content("Ön yüz örneği: dosya üretilmez.", "text/plain; charset=utf-8");
        [HttpPost("AktarSap")] public IActionResult AktarSap([FromBody] R123_SapAktarimRequest request) => Json(new { success = true, message = "Belge SAP'ye aktarıldı (ön yüz örneği).", docNum = "SAP-" + DateTime.Now.ToString("HHmmss") });
        [HttpPost("CreateVirmanJournalEntry")] public IActionResult CreateVirmanJournalEntry([FromBody] R123_VirmanCreationRequest request) => Json(new { success = true, message = "Virman yevmiye kaydı oluşturuldu (ön yüz örneği)." });
        [HttpPost("EksikBildirimKaydet")] public IActionResult EksikBildirimKaydet([FromBody] EksikBildirimRequestModel model) => Json(new { success = true, message = "Bildirim kaydedildi (ön yüz örneği)." });
        [HttpGet("EksikBildirimleriGetir")]
        public IActionResult EksikBildirimleriGetir(string bolum, string sirketDb)
        {
            var farkli = CekAkibetOrnek.Kayitlar.Where(k => k.Kontrol == "Farklı").Take(8).Select((k, i) => new EksikBildirimViewModel { Id = i + 1, Bolum = "Finans", Sirket = k.Sirket, GonderenKullanici = "Kerem Aksoy", Baslik = $"{k.No} plana aykırı çıktı", Aciklama = $"Nakit Akış Planlama planı {k.PlanlananTedarikci}; belge {k.IbrazYeri} yerine {k.IbrazTuru.ToLower(Tr)} edildi ({k.IbrazTarihi:dd.MM.yyyy}).", Maddeler = new List<string> { "Ciro / ibraz belgesini kontrol et", "Nakit Akış Planlama planını düzelt" }, Durum = "Bekliyor", KayitTarihi = (k.IbrazTarihi ?? DateTime.Today).ToString("dd.MM.yyyy"), TamamlanmaTarihi = "" }).ToList();
            return Json(new { success = true, data = farkli });
        }
        [HttpPost("EksikBildirimTamamla/{id}")] public IActionResult EksikBildirimTamamla(int id) => Json(new { success = true, message = "Bildirim tamamlandı olarak işaretlendi (ön yüz örneği)." });
        [HttpGet("AraCari")] public IActionResult AraCari(string db, string q) { string s = (q ?? "").ToUpper(Tr); return Json(new { results = CekOrnek.TedarikciAdlari.Where(t => s == "" || t.ToUpper(Tr).Contains(s)).Take(20).Select((t, i) => new { id = "320." + (i + 1).ToString("000"), text = t }).ToList() }); }
    }
}
