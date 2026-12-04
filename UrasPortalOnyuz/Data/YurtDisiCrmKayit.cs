using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Encodings.Web;
using System.Text.Json;

namespace WebApplication3.Data
{
    // YURT DIŞI SATIŞ CRM — KALICI KAYITLAR (4 Ara 2026)
    // Ekrandan yapılan işlemler App_Data/yurtdisi-crm.json dosyasında saklanır (TahsilatTakipKayit ile aynı kalıp; dizin PersonelMaliyetKalici.Dizin → PM_KALICI_DIZIN ya da içerik kökü).
    // Şimdilik tek işlem: SEVKİYAT PARTİSİNİN ÇIKIŞ TARİHİNİ (TERMİNİ) DEĞİŞTİRME — önceki ve yeni tarih, gerekçe, kullanıcı ve saat saklanır
    // (IT Geliştirme Talebi Rev. 2.0, s. 5: "İlk plan, önceki ve yeni tarih, gerekçe, kullanıcı ve saat saklanır").
    // Sipariş kayıtlarının kendisi henüz temsilidir (wwwroot/js/yurtdisi-crm-ornek.js); buradaki değişiklikler o kayıtların üzerine uygulanır.
    public static class YurtDisiCrmKayit
    {
        public class Termin
        {
            public int Id { get; set; }
            public string SiparisNo { get; set; }
            public int Parti { get; set; }
            public string Eski { get; set; }
            public string Yeni { get; set; }
            public string Gerekce { get; set; }
            public string Kullanici { get; set; }
            public string Zaman { get; set; }
        }
        class Depo_ { public List<Termin> Terminler { get; set; } = new List<Termin>(); }

        static readonly object Kilit = new object();
        static Depo_ _d;
        static readonly JsonSerializerOptions Secenek = new JsonSerializerOptions { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping, PropertyNameCaseInsensitive = true, WriteIndented = true };
        static string Dosya => string.IsNullOrEmpty(PersonelMaliyetKalici.Dizin) ? null : Path.Combine(PersonelMaliyetKalici.Dizin, "App_Data", "yurtdisi-crm.json");

        static Depo_ Yukle()
        {
            if (_d != null) return _d;
            _d = new Depo_();
            try { var f = Dosya; if (f != null && File.Exists(f)) _d = JsonSerializer.Deserialize<Depo_>(File.ReadAllText(f), Secenek) ?? new Depo_(); }
            catch (Exception ex) { Console.WriteLine($"[Kalıcı] Yurt Dışı CRM kayıtları okunamadı: {ex.Message}"); }
            _d.Terminler ??= new List<Termin>();
            return _d;
        }
        static void Yaz()
        {
            var f = Dosya; if (f == null) return;
            try { Directory.CreateDirectory(Path.GetDirectoryName(f)); File.WriteAllText(f, JsonSerializer.Serialize(_d, Secenek)); }
            catch (Exception ex) { Console.WriteLine($"[Kalıcı] Yurt Dışı CRM kayıtları yazılamadı: {ex.Message}"); }
        }

        public static List<Termin> Terminler() { lock (Kilit) { return Yukle().Terminler.ToList(); } }

        public static Termin TerminEkle(string siparisNo, int parti, string eski, string yeni, string gerekce, string kullanici)
        {
            lock (Kilit)
            {
                var d = Yukle();
                var t = new Termin { Id = d.Terminler.Count == 0 ? 1 : d.Terminler.Max(x => x.Id) + 1, SiparisNo = siparisNo, Parti = parti, Eski = eski ?? "", Yeni = yeni, Gerekce = gerekce, Kullanici = kullanici, Zaman = DateTime.Now.ToString("yyyy-MM-dd HH:mm") };
                d.Terminler.Add(t); Yaz();
                return t;
            }
        }
    }
}
