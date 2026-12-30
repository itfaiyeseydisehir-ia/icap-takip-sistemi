// ============================================================
// SEYDİŞEHİR İTFAİYESİ - İCAP TAKİP SİSTEMİ (Kurumsal Arayüz)
// ============================================================

// Sürüm: 17.12.2026 iyileştirme paketi
// İkonlar önce sitenin kendi klasöründen yüklenir (daha hızlı, GitHub raw sınırlarına takılmaz).
// Dosya bulunamazsa otomatik olarak GitHub raw adresine, o da olmazsa emojiye düşer.
const IKN_RAW = 'https://raw.githubusercontent.com/itfaiyeseydisehir-ia/icap-takip-sistemi/main/';
const IKN_YANGIN = 'yangin.png';
const IKN_KURTARMA = 'kask.png';
const IKN_DIGER = 'dalgic.png';
const mutlakUrl = yol => { try { return new URL(yol, location.href).href; } catch (e) { return IKN_RAW + yol; } };

// Yönetici rolleri tek yerde
const YONETICI_ROLLERI = ['vardiya_cavusu', 'grup_amiri', 'super_admin'];
const yoneticiMi = rol => YONETICI_ROLLERI.includes(rol);

// Çift dokunmayı engeller: aynı işlem bitmeden ikinci kez çalışmaz, butonu meşgul gösterir
const _kilitler = new Set();
async function tekSefer(anahtar, fn) {
  if (_kilitler.has(anahtar)) return;
  _kilitler.add(anahtar);
  const btn = document.activeElement && document.activeElement.tagName === 'BUTTON' ? document.activeElement : null;
  if (btn) btn.setAttribute('aria-busy', 'true');
  try { return await fn(); }
  finally { _kilitler.delete(anahtar); if (btn) btn.removeAttribute('aria-busy'); }
}

function ekranDegistir(id) {
  document.querySelectorAll('.ekran-orta, .ekran').forEach(e => e.classList.remove('aktif'));
  const hedef = document.getElementById(id);
  if (hedef) hedef.classList.add('aktif');
}

window.onerror = function (msg, url, line) {
  console.error("SİSTEM HATASI: " + msg + "\nSatır: " + line);
  return false;
};

const SUPABASE_URL = "https://avrdeswpdubsonijbajt.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImF2cmRlc3dwZHVic29uaWpiYWp0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMxMjMzODEsImV4cCI6MjEwODY5OTM4MX0.2bnmnhjk6g3fS9zEOda552GZpZ6TjY0889pd9DT6zl4";

let sb = null;
const ivtsMobil = window.parent !== window && new URLSearchParams(location.search).get('ivts') === '2';
try { sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, ivtsMobil ? {
  auth:{storageKey:'ivts-frame-v2', persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}
} : {}); } catch (e) {}

const KARA_LISTE = ['123456','111111','000000','654321','123123','121212','112233','123321','111222','222333','123654','147258','159753','987654','999999','000111','123789','456123'];
let mevcutPersonel = null;
let sistemAyar = { aktif_vardiya: 1 };
let realtimeKanal = null;
let anlikKalanBakiye = 0; // izin formu için: kalan izin DAKİKASI (onay bekleyenler düşülmüş)

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function sureYaz(dk) { dk = Math.abs(dk || 0); return `${Math.floor(dk / 60)}s ${dk % 60}dk`; }
function saatYaz(t) { return new Date(t).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }); }
function tarihYaz(t) { return new Date(t).toLocaleDateString('tr-TR'); }
function rolAd(rol) {
  const m = { itfaiye_eri: 'İtfaiye Eri', itfaiye_soforu: 'İtfaiye Şoförü', vardiya_cavusu: 'Vardiya Çavuşu', grup_amiri: 'Grup Amiri', gunduz_85: 'Gündüz 8/5', gunduz_816: 'Gündüz 8/16', super_admin: 'Süper Admin' };
  return m[rol] || rol;
}
// Ekranda gösterilecek rol: Süper Admin yetkisi olan kişi, kurum içi görevi olarak "Gündüz Personeli" görünür (yetki değişmez)
function rolGoster(rol) { return rol === 'super_admin' ? 'Gündüz Personeli' : rolAd(rol); }
function rolRozet(rol) {
  const renk = { itfaiye_eri: 'r-mavi', itfaiye_soforu: 'r-turuncu', vardiya_cavusu: 'r-mor', grup_amiri: 'r-kirmizi', super_admin: 'r-kirmizi' }[rol] || 'r-gri';
  return `<span class="rozet ${renk}">${esc(rolAd(rol))}</span>`;
}
function baslikHtml(simge, metin, sag = '') {
  return `<div class="kart-baslik"><div class="kart-baslik-simge">${simge}</div>${metin}${sag ? `<div class="sag">${sag}</div>` : ''}</div>`;
}

// ---------- HESAPLAMALAR ----------

function kadroAd(kadro) { return kadro === 'isci' ? 'İşçi' : kadro === 'memur' ? 'Memur' : 'Kadro Seçilmemiş'; }
function kadroRozet(kadro) {
  const renk = kadro === 'isci' ? 'r-turuncu' : kadro === 'memur' ? 'r-mavi' : 'r-gri';
  return `<span class="rozet ${renk}">${kadroAd(kadro)}</span>`;
}
// Hesap/kullandırım kuralı: işçi ve (MEMUR_DA_FORMUL açıksa) memur aynı formülü kullanır
const isIsci = kadro => ISCI_FORMUL && (MEMUR_DA_FORMUL || kadro === 'isci');

// Dakikayı "X Saat Y Dk" yazar (işaretli)
function dkYaz(dk) {
  dk = Math.round(dk || 0);
  const isaret = dk < 0 ? '−' : '';
  dk = Math.abs(dk);
  const s = Math.floor(dk / 60), m = dk % 60;
  let res = '';
  if (s > 0) res += `${s} Saat `;
  if (m > 0) res += `${m} Dk`;
  return isaret + (res.trim() || '0 Dk');
}
function saatYazGun(saat) { return dkYaz((saat || 0) * 60); }
function sayiTr(n) { return String(Math.round(n * 100) / 100).replace('.', ','); }
function gunYaz(g) {
  g = Math.round((g || 0) * 100) / 100;
  return `${g < 0 ? '−' : ''}${sayiTr(Math.abs(g))} gün`;
}

// ---------- İCAP İZNİ KURALI (İşçi + Memur) ----------
// İŞÇİ: 14 saat 10 dakika icap görevini tamamlayan personele 24 saat (1 nöbet günü) izin. MEMUR: 1'e 1 (MEMUR_DA_FORMUL = false).
// Formül karşılığı: (Saat × 1,6) / 7,5 = gün; 14 sa 10 dk ≈ 3 gün ve 3 gün = 24 saat (her gün 8 saat izin).
// Eşik DAİRE BAŞKANLIĞININ BELİRTTİĞİ 14 sa 10 dk (850 dk) alınır; ara değerler orantılı: 850 / 3 = 283,33 dk = 8 saat izin.
// Eşiği değiştirmek için yalnızca TAM_GUN_ICAP_DK değerini değiştirmek yeterlidir.
// Hesap tam sayı aritmetiğiyle yapılır; gün, toplam icap üzerinden aşağı yuvarlanır.
// Memur için de aynı kural uygulansın mı? false = memur 1'e 1
// ISCI_FORMUL = false → işçi de memur gibi 1'e 1 çalışır: 24 saat icap = 24 saat izin (hak edilen izin = icap süresi, izin saat cinsinden talep edilir).
// 14 saat 10 dakika (850 dk) yalnızca evrak/dilekçede görünen resmî rakamdır, program hesabında kullanılmaz.
// Eski formüle (14 sa 10 dk = 24 saat izin) dönmek için true yapın.
const ISCI_FORMUL = false;
const MEMUR_DA_FORMUL = false; // memur: 1 saat icap = 1 saat izin (24 saat icap → 24 saat izin hakkı, kullanınca 24 saat düşer); işçi: 14 sa 10 dk → 24 saat
const IZIN_GUN_DK = 24 * 60;          // 1 tam izin günü = 24 saatlik nöbet günü
const ISCI_IS_GUNU_DK = 8 * 60;       // her "gün" = 8 saat izin
const TAM_GUN_ICAP_DK = 850;          // 24 saat izin için gereken icap: 14 saat 10 dakika
const ISCI_GUN_ICAP_DK = TAM_GUN_ICAP_DK / 3;      // 8 saat izin için gereken icap = 283,33 dk
const ISCI_TAM_GUN_ICAP_DK = TAM_GUN_ICAP_DK;
function iscideGunHak(toplamDk) { return Math.floor(Math.round((toplamDk || 0) * 3) / TAM_GUN_ICAP_DK); }
function icapGunKatki(dk) { return (dk || 0) * 3 / TAM_GUN_ICAP_DK; } // tek icabın gün karşılığı (bilgi amaçlı)

// Dönüş: işçi → { isci:true, toplamDk, kullanilanDk, hakGun, hakDk, kalanDk, tamGun, sonrakiTamGunDk, ilerleme }
//        memur → { isci:false, toplamDk, kullanilanDk, kalanDk }
// İcap bakiyeleri YILLIK'tır: her yıl 1 Ocak'ta sıfırlanır, bir sonraki yıla devretmez.
// Bir icap, BAŞLADIĞI yıla; bir izin, İZİN TARİHİNİN yılına sayılır.
const bakiyeYili = () => new Date().getFullYear();
const yilOf = z => (typeof z === 'string' && /^\d{4}-/.test(z)) ? parseInt(z.slice(0, 4), 10) : new Date(z).getFullYear();
function bakiyeHesapla(icaplar, izinler, kadro, yil = bakiyeYili()) {
  icaplar = (icaplar || []).filter(k => yilOf(k.baslama_zamani) === yil);
  izinler = (izinler || []).filter(x => yilOf(x.izin_tarihi) === yil);
  const toplamDk = (icaplar || []).reduce((s, k) => s + (k.toplam_dakika || 0), 0);
  const kullanilanDk = (izinler || []).reduce((s, x) => s + (x.talep_edilen_dakika || 0), 0);
  if (isIsci(kadro) || MEMUR_DA_FORMUL) {
    const hakGun = iscideGunHak(toplamDk);
    const hakDk = hakGun * ISCI_IS_GUNU_DK;
    const kalanDk = hakDk - kullanilanDk;
    const tamGun = Math.max(0, Math.floor(kalanDk / IZIN_GUN_DK));
    // Bir sonraki 24 saatlik izin günü için kaç formül günü (8 saat) daha gerekiyor?
    const artik = ((kalanDk % IZIN_GUN_DK) + IZIN_GUN_DK) % IZIN_GUN_DK;
    const gerekliGun = (IZIN_GUN_DK - artik) / ISCI_IS_GUNU_DK;
    const sonrakiTamGunDk = Math.max(0, (hakGun + gerekliGun) * ISCI_GUN_ICAP_DK - toplamDk);
    const ilerleme = Math.max(0, Math.min(1, 1 - sonrakiTamGunDk / (gerekliGun === 3 ? ISCI_TAM_GUN_ICAP_DK : Math.max(gerekliGun, 1) * ISCI_GUN_ICAP_DK)));
    return { isci: true, toplamDk, kullanilanDk, hakGun, hakDk, kalanDk, tamGun, sonrakiTamGunDk, ilerleme };
  }
  return { isci: false, toplamDk, kullanilanDk, kalanDk: toplamDk - kullanilanDk };
}
const bakiyeEksiMi = b => b.kalanDk < 0;
// Memur ve işçi AYNI kuralla çalışır: hak 1'e 1 hesaplanır, izin yalnızca 24 saatlik tam gün (24-48-72 saat...) periyotlarla talep edilir.
const izinGunluk = kadro => true;

function bakiyeDokumHtml(b, kadro, kompakt = false) {
  const eksi = bakiyeEksiMi(b);
  const hakDk = b.isci ? b.hakDk : b.toplamDk;           // hak edilen izin (dakika)
  const gunluk = izinGunluk(kadro);
  const tamGun = b.isci ? b.tamGun : Math.max(0, Math.floor(b.kalanDk / IZIN_GUN_DK));
  const sonrakiTamGunDk = b.isci ? b.sonrakiTamGunDk : (b.kalanDk < 0 ? IZIN_GUN_DK - b.kalanDk : IZIN_GUN_DK - (b.kalanDk % IZIN_GUN_DK));
  const uyari = !kadro ? `<div class="uyari" style="margin-top:10px">⚠️ <span>Kadronuz (memur/işçi) seçilmemiş. Yöneticinize bildirin.</span></div>` : '';
  const aciklama = (metin) => `<details style="margin-top:12px"><summary style="cursor:pointer;font-weight:700;font-size:13px;color:var(--blue)">Nasıl hesaplanır?</summary><div style="font-size:12.5px;line-height:1.55;color:var(--text);margin-top:8px">${metin}</div></details>`;

  if (kompakt) {
    return `<div class="dokum"><div class="dokum-satir kalan ${eksi ? 'eksi' : ''}"><span>Kalan izin</span><b>${dkYaz(b.kalanDk)}</b></div></div>`;
  }
  const hesapMetin = b.isci
    ? `Daire başkanlığı uygulaması: <b>14 saat 10 dakika icap görevini tamamlayan personele 24 saat izin</b> verilir.<br>Ara süreler orantılıdır: her 4 saat 43 dakika icap = 8 saat izin. İzin 24 saatlik tam gün olarak kullanılır.`
    : (gunluk ? `<b>24 saat icap = 24 saat izin</b> hakkı doğar. İzin <b>24 saatlik periyotlar</b> halinde (24 - 48 - 72 saat…) talep edilir; talep için en az 24 saatlik icap bakiyesi gerekir.` : `İcap süreniz kadar izin kullanırsınız: <b>1 saat icap = 1 saat izin</b> (24 saat icap = 24 saat izin).`);
  return `<div class="dokum">
      <div class="dokum-satir"><span>İcap Saati</span><b>${dkYaz(b.toplamDk)}</b></div>
      <div class="dokum-satir eksi"><span>Kullanılan İzin</span><b>${dkYaz(b.kullanilanDk)}</b></div>
      <div class="dokum-satir kalan ${eksi ? 'eksi' : ''}"><span>Kalan İzin</span><b>${dkYaz(b.kalanDk)}</b></div>
    </div>
    ${gunluk ? `<div style="margin-top:12px;display:flex;flex-direction:column;gap:8px">
      ${tamGun > 0 ? `<div style="display:flex;align-items:center;gap:12px;background:#e8f6ee;border:1px solid #bfe3cd;border-radius:12px;padding:12px 14px">
        <div style="font-size:22px">✅</div>
        <div><div style="font-size:11px;font-weight:800;letter-spacing:.06em;color:#2f7d4f">KULLANILABİLİR İZİN</div>
        <div style="font-size:16px;font-weight:800;color:#1c5a37">${tamGun} tam gün (${tamGun * 24} saat)</div></div></div>` : ''}
      <div style="display:flex;align-items:center;gap:12px;background:#fff8ea;border:1px solid #f1dcae;border-radius:12px;padding:12px 14px">
        <div style="font-size:22px">⏳</div>
        <div style="flex:1;min-width:0"><div style="font-size:11px;font-weight:800;letter-spacing:.06em;color:#9a6a12">${tamGun > 0 ? 'SONRAKİ 24 SAATLİK İZNE KALAN İCAP' : '24 SAATLİK İZNE KALAN İCAP'}</div>
        <div style="font-size:18px;font-weight:800;color:#6b4708">${dkYaz(sonrakiTamGunDk)}</div>
        ${(() => { const oran = b.isci ? b.ilerleme : Math.max(0, Math.min(1, 1 - sonrakiTamGunDk / IZIN_GUN_DK)); return `<div class="ilerleme" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(oran * 100)}"><div style="width:${Math.round(oran * 100)}%"></div></div><div class="ilerleme-yazi">%${Math.round(oran * 100)} tamamlandı</div>`; })()}</div></div>
    </div>` : ''}
    <div style="margin-top:10px"><span class="rozet r-mavi">${MEMUR_DA_FORMUL ? 'İşçi / Memur' : kadroAd(kadro)}</span></div>
    ${aciklama(hesapMetin + `<br><br>İcap bakiyeleri <b>her yıl 1 Ocak'ta sıfırlanır</b>, bir sonraki yıla devretmez. (Şu an: ${bakiyeYili()} yılı bakiyesi)`)}${uyari}`;
}

function toast(msg, tip = 'hata') {
  const t = document.getElementById('toast');
  t.innerText = msg;
  t.style.background = tip === 'hata' ? '#9a0c23' : (tip === 'bilgi' ? '#1d4ed8' : '#12805c');
  t.setAttribute('role', 'status');
  t.classList.add('gorunur');
  clearTimeout(toast._z);
  toast._z = setTimeout(() => t.classList.remove('gorunur'), tip === 'bilgi' ? 6000 : (msg.length > 70 ? 5000 : 3000));
  if (tip !== 'hata' && navigator.vibrate) navigator.vibrate(20);
}

// ---------- LOG ----------
async function logEkle(islem, aciklama = "") {
  if (!mevcutPersonel) return;
  try {
    const { error } = await sb.from('log_kayitlari').insert([{
      personel_id: mevcutPersonel.id,
      ad_soyad_snapshot: mevcutPersonel.ad_soyad,
      islem: islem,
      aciklama: aciklama
    }]);
    if (error) { console.error("Log Eklenemedi:", error.message); if (!window.__logUyarildi) { window.__logUyarildi = true; toast("Sistem hareketi kaydedilemedi: " + error.message); } }
  } catch (e) { console.error("Log Hatası:", e); }
}

// ---------- GİRİŞ & KAYIT ----------
document.getElementById('girisForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if(ivtsMobil){window.parent.postMessage({tip:'icap-yenile'},'https://necipkut.github.io'); return;}
  const email = document.getElementById('girisEmail').value.trim().toLowerCase();
  const sifre = document.getElementById('girisSifre').value;
  document.getElementById('girisHata').innerText = 'Giriş yapılıyor...';
  if (!sb) { document.getElementById('girisHata').innerText = 'Sistem yüklenemedi. İnternet bağlantınızı kontrol edip sayfayı yenileyin.'; return; }
  const { data, error } = await sb.auth.signInWithPassword({ email, password: sifre });
  if (error) document.getElementById('girisHata').innerText = /fetch|network/i.test(error.message || '') ? 'Bağlantı hatası. İnternetinizi kontrol edin.' : (/rate|too many/i.test(error.message || '') ? 'Çok fazla deneme yapıldı. Birkaç dakika sonra tekrar deneyin.' : 'Hatalı e-posta veya şifre!');
  else oturumBaslat(data.user);
});

document.getElementById('kayitForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('kayitEmail').value.trim().toLowerCase();
  const sifre = document.getElementById('kayitSifre').value;
  const hataEl = document.getElementById('kayitHata');
  hataEl.innerText = '';
  if (!/^\d{6}$/.test(sifre)) return hataEl.innerText = "Şifre 6 haneli rakam olmalıdır.";
  if (KARA_LISTE.includes(sifre) || /^(\d)\1{5}$/.test(sifre) || '0123456789'.includes(sifre) || '9876543210'.includes(sifre)) return hataEl.innerText = "Bu şifre çok yaygın, başka bir 6 hane girin.";

  hataEl.innerText = 'Kontrol ediliyor...';
  // Giriş yapmamış kişi personel listesini okuyamaz; yalnızca bu e-postanın durumunu soran güvenli fonksiyon kullanılır
  let durum = null;
  const { data: kd, error: kdHata } = await sb.rpc('kayit_durumu', { p_email: email });
  if (kdHata) return hataEl.innerText = 'Kayıt kontrolü yapılamadı. Tekrar deneyin.';
  durum = kd;
  if (durum === 'yok') return hataEl.innerText = "Bu e-posta sistemde kayıtlı değil. Yöneticinize başvurun.";
  if (durum === 'bagli') return hataEl.innerText = "Bu hesap zaten oluşturulmuş.";

  const { data, error } = await sb.auth.signUp({ email, password: sifre, options: { emailRedirectTo: 'https://itfaiyeseydisehir-ia.github.io/icap-takip-sistemi/' } });
  if (error) { hataEl.innerText = 'Kayıt tamamlanamadı. Hesabınız varsa PIN Şifremi Unuttum seçeneğini kullanın. ' + error.message; return; }
  if (data.session) { await sb.auth.signOut({scope:'local'}); hataEl.innerText = 'E-posta doğrulaması henüz etkin değil. Yöneticinize başvurun.'; return; }
  document.getElementById('kayitSifre').value = '';
  hataEl.innerText = 'E-postanıza gönderilen doğrulama bağlantısını açın. Spam klasörünü de kontrol edin. Ardından giriş yapabilirsiniz.';
});

// ---------- OTURUM ----------
let _oturumAciliyor = false;
async function oturumBaslat(user) {
  if (_oturumAciliyor || (mevcutPersonel && mevcutPersonel.auth_user_id === user.id)) return;
  _oturumAciliyor = true;
  try { await oturumBaslatIc(user); } finally { _oturumAciliyor = false; }
}
async function oturumBaslatIc(user) {
  let data, sorun;
  for(let n=0;n<3;n++){
    if(n) await new Promise(r=>setTimeout(r,n*1200));
    try {
      const bag=await sb.rpc('hesabi_bagla');
      if(bag.error) throw bag.error;
      const sonuc=await sb.from('personel').select('*').eq('auth_user_id',user.id).maybeSingle();
      if(sonuc.error) throw sonuc.error;
      data=sonuc.data;
      sorun=false;
      if(data) break;
    } catch (_) { sorun=true; }
  }
  if(sorun || data?.aktif !== true){
    document.getElementById('girisHata').innerText = sorun ?
      'Personel sorgusu tamamlanamadı. Bağlantıyı kontrol edip tekrar deneyin.' :
      'Aktif personel eşleşmesi doğrulanamadı. Yöneticiye başvurun.';
    if(ivtsMobil && !sorun) window.parent.postMessage({tip:'icap-kontrol'},'https://necipkut.github.io');
    return;
  }
  if((await sb.auth.getSession()).data?.session?.user?.id!==user.id) return;
  mevcutPersonel = data;
  const { data: ayar } = await sb.from('sistem_ayarlari').select('*').eq('id', 1).single();
  if (ayar) sistemAyar = ayar;

  document.getElementById('ustIsim').innerText = mevcutPersonel.ad_soyad;
  document.getElementById('ustRol').innerText = rolGoster(mevcutPersonel.rol).toLocaleUpperCase('tr-TR');
  document.getElementById('ustVardiya').innerHTML = `<b class="ust-ad">${esc(mevcutPersonel.ad_soyad)} · </b><span class="ust-vrd">${mevcutPersonel.vardiya ? mevcutPersonel.vardiya + '. Vardiya' : 'Gündüz Personeli'}</span>`;
  const bas = mevcutPersonel.ad_soyad.split(' ').filter(Boolean).map(x => x[0]).slice(0, 2).join('').toUpperCase();
  document.getElementById('ustAvatar').innerText = bas || '–';

  icapUstuSabitle623();
  ekranDegistir('ekranUygulama');
  panelYukle();
  realtimeBaslat();
}

async function cikisYap(manuel=true) {
  if(manuel && ivtsMobil){
    window.parent.postMessage({tip:'icap-manuel-cikis'},'https://necipkut.github.io');
    return;
  }
  manuelKullanabilir627 = false;
  document.getElementById('manuel627')?.remove();
  document.getElementById('bakiyeOzet627')?.remove();
  mevcutPersonel = null; // önce sıfırlanır: oturum kapanma olayı bu fonksiyonu tekrar tetiklemesin
  try { if (realtimeKanal) await sb.removeChannel(realtimeKanal); } catch (e) {}
  realtimeKanal = null;
  try { if(manuel) await sb.auth.signOut({scope:"local"}); } catch (e) {}
  // Çıkışta eski kullanıcının sayaç/widget'ı çalışmaya devam etmesin, ekranda bilgisi kalmasın
  ['icapBaslatanKart', 'icapGorevKart', 'aktifIcapListe', 'rolIcerik', 'kisiselBakiyeKart', 'logPenceresi', 'hizliIslemler', 'icapOzet'].forEach(id => { const e = document.getElementById(id); if (e) e.innerHTML = ''; });
  document.querySelectorAll('.modal').forEach(m => m.remove());
  acikPanel = null;
  _oncekiAktif = null;
  ekip52Secili.clear(); ekip52Sahip=null;
  widgetKapat();
  const sf = document.getElementById('girisSifre'); if (sf) sf.value = '';
  const gh = document.getElementById('girisHata'); if (gh) gh.innerText = '';
  document.title = 'Seydişehir İtfaiyesi - İcap Takip'; // Başlığı sıfırla
  ekranDegistir('ekranGiris');
}

function realtimeBaslat() {
  if (realtimeKanal) sb.removeChannel(realtimeKanal);
  realtimeKanal = sb.channel('icap-degisim')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'icap_gorevleri' }, () => panelYukleGecikmeli())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'hazir_icapcilar' }, () => panelYukleGecikmeli())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'icap_izin_talepleri' }, () => panelYukleGecikmeli())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'sistem_ayarlari' }, () => panelYukleGecikmeli())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'log_kayitlari' }, () => panelYukleGecikmeli(1500))
    .subscribe(durum => { if (durum === 'SUBSCRIBED' && _kanalKoptu) { _kanalKoptu = false; panelYukleGecikmeli(); } if (durum === 'CHANNEL_ERROR' || durum === 'TIMED_OUT' || durum === 'CLOSED') _kanalKoptu = true; });
}
let _kanalKoptu = false;

// Art arda gelen canlı değişiklikleri tek yenilemede toplar (bir işlemde 2-3 tablo değiştiği için)
let _yukleZamanlayici = null;
function panelYukleGecikmeli(ms = 400) {
  clearTimeout(_yukleZamanlayici);
  _yukleZamanlayici = setTimeout(() => panelYukle(), ms);
}

// Canlı bağlantı kopsa bile (telefon uykuya geçti, şebeke değişti) ekran en geç 60 sn'de bir tazelenir
let _sonYukleme = 0;
setInterval(() => {
  if (mevcutPersonel && !document.hidden && navigator.onLine && Date.now() - _sonYukleme > 60000) panelYukle();
}, 15000);

// ---------- DİĞER PERSONELİN İCAP HAREKETLERİNİ HABER VER ----------
// 5.8.2 — İcap hareketlerinde yalnız başlangıç için uyarı ver.
let _oncekiAktif = null;
function icapDegisimBildir(aktifler, kolonVar) {
  const simdi = new Map((aktifler || []).map(a => [a.id, {
    pid: a.personel_id, ad: a.personel?.ad_soyad || 'Bir personel',
    gorev: (a.gorev_aciklamasi || '').slice(0, 40), ist: istasyondaMi(a, kolonVar)
  }]));
  const onceki = _oncekiAktif;
  _oncekiAktif = simdi;
  if (!onceki || !mevcutPersonel) return; // ilk yüklemede bildirim yok
  const ben = mevcutPersonel.id, olaylar = [];
  simdi.forEach((k, id) => {
    if (k.pid === ben) return;
    const o = onceki.get(id);
    if (!o) olaylar.push(`🚨 ${k.ad} icap başlattı${k.gorev ? ' (' + k.gorev + ')' : ''}${k.ist ? '' : ' · Yolda'}`);
  });
  if (!olaylar.length) return;
  const metin = olaylar.slice(0, 4).join('\n') + (olaylar.length > 4 ? `\n+${olaylar.length - 4} hareket daha` : '');
  toast(metin, 'bilgi');
  if (navigator.vibrate) navigator.vibrate([120, 80, 120]);
  // Uygulama arka plandaysa ve bildirim izni verilmişse telefon bildirimi de gönder
  if (document.hidden && 'Notification' in window && Notification.permission === 'granted' && navigator.serviceWorker) {
    navigator.serviceWorker.ready.then(r => r.showNotification('İcap Hareketi', {
      body: metin, tag: 'icap-hareket', renotify: true, icon: mutlakUrl('icon-512.png?v=3')
    })).catch(() => {});
  }
}

// 6.2.3 — Başlık, bağlantı uyarısı ve canlı özet tek parça sabitlenir.
function icapUstuSabitle623() {
  const ekran = document.getElementById('ekranUygulama');
  if (!ekran || document.getElementById('icapUst623')) return;
  const baslik = ekran.querySelector('.ust-bar');
  const ozet = document.getElementById('icapOzet');
  const serit = document.getElementById('baglantiSerit');
  if (!baslik || baslik.parentElement !== ekran || !ozet || !ekran.contains(ozet)) return;

  const stil = document.createElement('style');
  stil.textContent = `
    #ekranUygulama > #icapUst623 {
      position:sticky;top:0;z-index:100;background:var(--bg,#eef1f5);
      display:flex;flex-direction:column;gap:6px;
    }
    #ekranUygulama #icapUst623 > .ust-bar {
      position:relative;top:auto;z-index:auto;margin:0 4px;
    }
    #icapUst623 > #baglantiSerit, #icapUst623 > #icapOzet {
      position:static;top:auto;z-index:auto;
    }
    #icapUst623 > #icapOzet {
      box-sizing:border-box;width:calc(100% - 20px);max-width:740px;margin:0 auto;
    }
  `;
  document.head.appendChild(stil);
  const ust = document.createElement('div');
  ust.id = 'icapUst623';
  ekran.insertBefore(ust, baslik);
  ust.appendChild(baslik);
  if (serit && serit.parentElement === ekran) ust.appendChild(serit);
  ust.appendChild(ozet);
}

// Herkesin göreceği canlı özet: kaç kişi yolda, kaç kişi istasyonda
function icapOzetCiz(aktifler, kolonVar) {
  const el = document.getElementById('icapOzet');
  if (!el) return;
  const liste = aktifler || [];
  const ist = liste.filter(a => istasyondaMi(a, kolonVar)).length;
  const yol = liste.length - ist;
  const saat = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  el.innerHTML = `<div class="ozet-ust"><span class="ozet-baslik">CANLI İCAP DURUMU</span><span class="ozet-canli"><span class="canli"></span>Güncellendi ${saat}</span></div>
    <div class="ozet-sayilar">
      ${yol ? `<div class="ozet-kutu yol var"><div class="ozet-sayi">${yol}</div><div class="ozet-etiket">🚗 Yolda</div></div>` : ''}
      <div class="ozet-kutu ist${ist ? ' var' : ''}"><div class="ozet-sayi" id="aktifIcapSayisi">${ist}</div><div class="ozet-etiket"><span class="istasyon622" aria-hidden="true"><svg viewBox="0 0 32 32" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
        <path d="M2 12 16 3l14 9M4 11v17h24V11M2 28h28M7 28V17h7v11m4 0V17h7v11M7 21h7m4 0h7M7 24h7m4 0h7"/>
        <path d="M16 7c0 2-3 3-3 5a3 3 0 0 0 6 0l-1-2-1 1z" stroke-width="1.45"/>
      </svg></span><span>İstasyondaki Hazır İcapçı Sayısı</span></div></div>
    </div>
    <style>
      /* 6.2.2 — Canlı İcap Durumu. Mevcut sayaç ve Yolda stilleri korunur. */
      #icapOzet.icap-ozet{
        /* 6.2.4 — Üst başlıkla aynı kırmızı çerçeve */
        background:linear-gradient(#fff9eb,#fff9eb) padding-box,
          linear-gradient(145deg,#ff7076 0%,#94101b 23%,#e5182e 48%,#ff6974 72%,#850912 100%) border-box;
        border:3px solid transparent;border-radius:17px;
        box-shadow:0 4px 12px #122b4b24;padding:0;
      }
      #icapOzet.icap-ozet .ozet-ust{
        display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;
        margin:0;gap:4px 6px;padding:7px 10px;background:#0c2346;border-radius:14px 14px 0 0;
      }
      #icapOzet.icap-ozet .ozet-baslik{
        font:800 clamp(11px,3.1vw,14px)/1.2 system-ui;letter-spacing:0;color:white;
      }
      #icapOzet.icap-ozet .ozet-baslik::before{content:none}
      #icapOzet.icap-ozet .ozet-canli{
        display:inline-flex;align-items:center;gap:5px;padding:0;margin-left:auto;background:none;
        font:650 clamp(10px,2.7vw,12px)/1.2 system-ui;font-variant-numeric:tabular-nums;color:white;
      }
      #icapOzet.icap-ozet .ozet-canli .canli{
        background:#71edc1;width:7px;height:7px;border-radius:50%;margin:0;animation:none;box-shadow:none;
      }
      #icapOzet.icap-ozet .ozet-sayilar{padding:6px 9px;gap:5px}
      #icapOzet.icap-ozet .ozet-kutu.ist{
        display:flex;align-items:center;gap:7px;padding:0;min-height:33px;
        background:transparent;border:0;box-shadow:none;
      }
      #icapOzet.icap-ozet .ozet-kutu.ist .ozet-etiket{
        display:flex;align-items:center;gap:8px;min-width:0;flex:1;
        text-align:left;color:#102848;font:800 clamp(14px,3.9vw,17px)/1.2 system-ui;
        letter-spacing:-.25px;white-space:normal;overflow-wrap:anywhere;
      }
      #icapOzet .istasyon622{
        display:grid;place-items:center;flex:none;width:31px;height:31px;
        color:#102848;background:linear-gradient(135deg,#ffcd41,#ffb511);border-radius:9px;
      }
      @media(max-width:360px){
        #icapOzet.icap-ozet .ozet-ust{padding:7px}
        #icapOzet.icap-ozet .ozet-sayilar{padding:6px}
        #icapOzet.icap-ozet .ozet-kutu.ist .ozet-etiket{gap:5px;font-size:13px}
        #icapOzet .istasyon622{width:26px;height:26px;border-radius:7px}
        #icapOzet .istasyon622 svg{width:22px;height:22px}
      }
    </style>`;
}

// Bağlantı durumu: internet gidince şerit göster, gelince verileri tazele
function baglantiDurumu() {
  const s = document.getElementById('baglantiSerit');
  if (s) s.classList.toggle('gorunur', !navigator.onLine);
}
window.addEventListener('offline', baglantiDurumu);
window.addEventListener('online', () => { baglantiDurumu(); if (mevcutPersonel) panelYukleGecikmeli(200); });

// Uygulama uzun süre arka planda kaldıysa (telefon kilitliyken canlı bağlantı kopabilir) dönüşte verileri yenile
let _gizlenmeAni = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { _gizlenmeAni = Date.now(); return; }
  if (mevcutPersonel && _gizlenmeAni && Date.now() - _gizlenmeAni > 30000) panelYukleGecikmeli(100);
});

// ---------- İCAP AŞAMALARI: YOLDA → İSTASYONDA ----------
// Personel "İcap Görevini Başlat"a basınca yola çıkar (yolda); istasyona varınca "İstasyondayım"a basar (aktif icap görevli).
// istasyona_varis_zamani boşsa personel yoldadır. Sütun veritabanında henüz yoksa eski davranış korunur (herkes istasyonda sayılır).
function varisKolonuVar(liste) { return !liste || liste.length === 0 || ('istasyona_varis_zamani' in liste[0]); }
function istasyondaMi(a, kolonVar) { return !kolonVar || !!a.istasyona_varis_zamani; }
function aktifSatirHtml(a, durum, sureGizle = false) {
  const dk = Math.floor((new Date() - new Date(a.baslama_zamani)) / 60000);
  const ad = a.personel?.ad_soyad || '';
  const bas = ad.split(' ').filter(Boolean).map(x => x[0]).slice(0, 2).join('').toUpperCase();
  const yolda = durum === 'yolda';
  const durumRozet = yolda
    ? '<span class="rozet r-turuncu" style="font-size:13px;padding:5px 12px;font-weight:800"><span style="font-size:16px;vertical-align:-1px">🚗</span> Yolda</span>'
    : '';
  const saatler = `<span class="aktif-saat">Başlama ${saatYaz(a.baslama_zamani)}${!yolda && a.istasyona_varis_zamani ? ' · Varış ' + saatYaz(a.istasyona_varis_zamani) : ''}</span>`;
  const meta = [rolGoster(a.personel?.rol), a.gorev_aciklamasi].filter(Boolean).map(esc).join(' · ');
  return `<div class="aktif-satir${yolda ? '' : ' ist'}">
        <div class="aktif-avatar">${esc(bas)}</div>
        <div class="aktif-bilgi">
          <div class="aktif-isim">${esc(ad)}</div>
          <div class="aktif-meta">${meta}</div>
          <div class="aktif-alt">${durumRozet}${saatler}</div>
        </div>
        ${sureGizle ? '' : `<span class="rozet r-yesil aktif-sure" data-baslama="${esc(a.baslama_zamani)}">${sureYaz(dk)}</span>`}
      </div>`;
}

// ---------- ANA PANEL ----------
// Aynı anda tek yükleme çalışır; yükleme sürerken gelen istek, bitince bir kez daha çalıştırılır
let _yukleniyor = false, _tekrarYukle = false;
async function panelYukle() {
  if (!mevcutPersonel) return;
  if (_yukleniyor) { _tekrarYukle = true; return; }
  _yukleniyor = true;
  try { await panelYukleIc(); }
  catch (e) {
    console.error('Panel yüklenemedi', e);
    toast(navigator.onLine ? 'Veriler yüklenemedi, tekrar deneniyor...' : 'İnternet bağlantısı yok.');
    if (navigator.onLine) panelYukleGecikmeli(5000);
  } finally {
    _yukleniyor = false;
    if (_tekrarYukle) { _tekrarYukle = false; panelYukleGecikmeli(150); }
  }
}
const _iptalEdilenEkipler = new Set();

// 6.1.5 — Her aktif personelin hareket özetini oku. Eski RLS'yi aşarak
// özel açıklama açılmaz; yalnız zaten okunabilen kayıt ayrıntıları korunur.
async function ivts615LogOku() {
  const sahip=mevcutPersonel?.id;
  const [eski, ortak]=await Promise.all([
    sb.from('log_kayitlari').select('*').order('ne_zaman',{ascending:false}).limit(10),
    sb.rpc('ivts615_sistem_hareketleri')
  ]);
  if(!sahip||mevcutPersonel?.id!==sahip)return {data:[],error:null};
  if(ortak.error)return eski; // önceki çalışma korunur
  const birlesik=new Map((ortak.data||[]).map(l=>[String(l.id),l]));
  if(!eski.error)for(const l of eski.data||[])birlesik.set(String(l.id),l);
  return {data:[...birlesik.values()].sort((a,b)=>Date.parse(b.ne_zaman)-Date.parse(a.ne_zaman)).slice(0,10),error:null};
}

async function panelYukleIc() {
  if (!mevcutPersonel) return;
  const kid = mevcutPersonel.id;
  // Birbirinden bağımsız sorgular paralel çalışır (eskiden sırayla 7-8 sorgu bekleniyordu)
  const [rAktif, rAyar, rHazirRpc, rIcapGecmis, rBekleyen, rIzinGecmis, rLog] = await Promise.all([
    sb.from('icap_gorevleri').select('*, personel:personel_id(ad_soyad, rol)').eq('durum', 'aktif').order('baslama_zamani', { ascending: true }),
    sb.from('sistem_ayarlari').select('*').eq('id', 1).single(),
    sb.rpc('hazir_icapci_listesi'),
    sb.from('icap_gorevleri').select('*').eq('personel_id', kid).eq('durum', 'onaylandi').order('baslama_zamani', { ascending: false }),
    sb.from('icap_gorevleri').select('*').eq('personel_id', kid).eq('durum', 'onay_bekliyor').order('baslama_zamani', { ascending: false }),
    sb.from('icap_izin_talepleri').select('*').eq('personel_id', kid).eq('durum', 'onaylandi').order('izin_tarihi', { ascending: false }),
    ivts615LogOku()
  ]);
  if (rAktif.error && /fetch|network/i.test(rAktif.error.message || '')) throw rAktif.error;
  if (!mevcutPersonel) return; // yükleme sırasında çıkış yapıldıysa
  const aktifler = rAktif.data;
  const kolonVar = varisKolonuVar(aktifler);
  const istasyondakiler = (aktifler || []).filter(a => istasyondaMi(a, kolonVar));
  if (!rAktif.error) { _sonYukleme = Date.now(); icapOzetCiz(aktifler, kolonVar); icapDegisimBildir(aktifler, kolonVar); }
  // İstasyon sayısı canlı özet içinde, yalnızca başarılı sorguda güncellenir.
  const aktifPano = document.getElementById('aktifIcapPano');
  if (aktifPano) aktifPano.style.display = istasyondakiler.length > 0 ? 'flex' : 'none';
  
  if (rAyar.data) sistemAyar = rAyar.data;
  document.getElementById('kpiVardiya').innerText = (sistemAyar.aktif_vardiya || '–') + '. Vardiya';
  nobetCiz();

  let aHtml = '';
  if (istasyondakiler.length > 0) {
    aHtml = `<div class="aktif-liste kompakt">${istasyondakiler.map(a => aktifSatirHtml(a, 'istasyonda')).join('')}</div>`;
  } else { aHtml = '<div class="bos">Şu an istasyonda icap görevli personel yok.</div>'; }
  document.getElementById('aktifIcapListe').innerHTML = aHtml;

  let hazirHam = null;
  // tüm personelin ekipleri adlarıyla görebilmesi için (SQL güncellemesi)
  if (!rHazirRpc.error && Array.isArray(rHazirRpc.data)) hazirHam = rHazirRpc.data.map(h => ({ ...h, er: { ad_soyad: h.er_ad }, sofor: { ad_soyad: h.sofor_ad } }));
  if (!hazirHam) ({ data: hazirHam } = await sb.from('hazir_icapcilar').select('*, er:er_personel_id(ad_soyad), sofor:sofor_personel_id(ad_soyad)').eq('durum', 'aktif').gte('bitis_zamani', new Date().toISOString()));

  const hazirlar = (hazirHam || []).filter(h => h.vardiya !== sistemAyar.aktif_vardiya);
  const bayatlar = (hazirHam || []).filter(h => h.vardiya === sistemAyar.aktif_vardiya);
  // Nöbete giren vardiyanın eski ekibi iptal edilir (her yenilemede tekrar tekrar gönderilmez)
  const yeniBayat = bayatlar.filter(b => !_iptalEdilenEkipler.has(b.id));
  if (yeniBayat.length > 0 && yoneticiMi(mevcutPersonel.rol)) {
    yeniBayat.forEach(b => _iptalEdilenEkipler.add(b.id));
    sb.from('hazir_icapcilar').update({ durum: 'iptal' }).in('id', yeniBayat.map(b => b.id)).then(() => {});
  }

  const icapGecmis = rIcapGecmis.data, bekleyenIcaplarim = rBekleyen.data, izinGecmis = rIzinGecmis.data;

  const bakiye = bakiyeHesapla(icapGecmis, izinGecmis, mevcutPersonel.kadro);

  const tumGecmis = [];
  if (icapGecmis) icapGecmis.forEach(g => {
      tumGecmis.push({ tip: 'icap', tarih: g.baslama_zamani, data: g });
  });
  if (izinGecmis) izinGecmis.forEach(g => {
      tumGecmis.push({ tip: 'izin', tarih: g.izin_tarihi + 'T00:00:00', data: g });
  });
  tumGecmis.sort((a, b) => new Date(b.tarih) - new Date(a.tarih));

  let gecmisHtml = '';
  if (tumGecmis.length > 0) {
    let rows = '';
    tumGecmis.forEach(x => {
      if (x.tip === 'icap') {
        let sureHtml = `<div style="font-weight:800; font-size:13px; color:var(--text);">${dkYaz(x.data.toplam_dakika)}</div>`;

        rows += `<tr>
          <td><span class="rozet r-yesil">İcap</span></td>
          <td><div class="hucre-isim">${tarihYaz(x.data.baslama_zamani)}</div><div class="hucre-alt">${saatYaz(x.data.baslama_zamani)} - ${saatYaz(x.data.bitis_zamani)}${x.data.gorev_aciklamasi ? ' · ' + esc(x.data.gorev_aciklamasi) : ''}</div></td>
          <td class="sag">${sureHtml}</td></tr>`;
      } else {
        rows += `<tr>
          <td><span class="rozet r-mor">İzin</span></td>
          <td><div class="hucre-isim">${tarihYaz(x.data.izin_tarihi)}</div><div class="hucre-alt">${esc(x.data.aciklama || 'İzin kullanımı')}</div>${mevcutPersonel.kadro === 'memur' ? `<button type="button" class="cizelge-btn" onclick="izinCizelgeIndir('${x.data.id}')">📄 Mesai Çizelgesi (Excel)</button>` : ''}</td>
          <td class="sag eksi">-${izinGunluk(mevcutPersonel.kadro) ? gunYaz(x.data.talep_edilen_dakika / IZIN_GUN_DK) : dkYaz(x.data.talep_edilen_dakika)}</td></tr>`;
      }
    });
    
    if(rows){
        gecmisHtml = `<div class="tbl-wrap scroll" style="margin-top:16px;"><table class="tbl" style="min-width:0"><thead><tr><th>Tür</th><th>Detay</th><th class="sag">Süre</th></tr></thead><tbody>${rows}</tbody></table></div>`;
    } else { gecmisHtml = ''; }
  } else { gecmisHtml = ''; }

  // Henüz onaylanmamış icaplar: bakiyeye onaydan sonra eklenir
  let bekleyenHtml = '';
  if (bekleyenIcaplarim && bekleyenIcaplarim.length) {
    const toplamBekleyen = bekleyenIcaplarim.reduce((t, g) => t + (g.toplam_dakika || 0), 0);
    const satirlar = bekleyenIcaplarim.map(g => `<tr>
        <td><div class="hucre-isim">${tarihYaz(g.baslama_zamani)}</div><div class="hucre-alt">${saatYaz(g.baslama_zamani)} - ${g.bitis_zamani ? saatYaz(g.bitis_zamani) : ''}${g.gorev_aciklamasi ? ' · ' + esc(g.gorev_aciklamasi) : ''}</div></td>
        <td class="sag"><div style="font-weight:800;font-size:13px">${dkYaz(g.toplam_dakika)}</div></td></tr>`).join('');
    bekleyenHtml = `<div style="margin-top:16px">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px">
        <b style="font-size:14px">⏳ Onay Bekleyen İcaplarım</b><span class="rozet r-turuncu">${bekleyenIcaplarim.length} icap · ${dkYaz(toplamBekleyen)}</span>
      </div>
      <div class="hucre-alt" style="margin-bottom:6px">Amiriniz onayladığında bakiyenize eklenir.</div>
      <div class="tbl-wrap scroll"><table class="tbl" style="min-width:0"><thead><tr><th>İcap</th><th class="sag">Süre</th></tr></thead><tbody>${satirlar}</tbody></table></div>
    </div>`;
  }

  document.getElementById('kisiselBakiyeKart').innerHTML = `
    <div class="kart">
      ${baslikHtml('💼', 'İcap Bakiyem')}
      ${bakiyeDokumHtml(bakiye, mevcutPersonel.kadro)}
      ${bekleyenHtml}
      ${gecmisHtml}
    </div>`;

  await rolIcerikCiz(aktifler, hazirlar);

  let logHtml = '';
  try {
    const { data: loglar, error: logHata } = rLog;
    if (logHata) { console.error('Log okunamadı:', logHata.message); logHtml = `<div class="bos">Loglar okunamadı: ${esc(logHata.message)}</div>`; }
    else if (loglar && loglar.length > 0) {
      loglar.forEach(l => {
        logHtml += `<div class="log-item"><div class="log-nokta"></div><div>
          <div><strong>${esc(l.ad_soyad_snapshot)}</strong> · <span class="log-islem">${esc(l.islem)}</span></div>
          <div class="log-zaman">${tarihYaz(l.ne_zaman)} ${saatYaz(l.ne_zaman)}${l.aciklama ? ' · ' + esc(l.aciklama) : ''}</div>
        </div></div>`;
      });
    } else { logHtml = '<div class="bos">Henüz sistem hareketi yok.</div>'; }
  } catch (err) { logHtml = '<div class="bos">Loglar yüklenemedi.</div>'; }

  const logKutu = document.getElementById('logPenceresi');
  if (logKutu) {
    logKutu.innerHTML = `${baslikHtml('📜', 'Sistem Hareketleri')}<div class="scroll">${logHtml}</div>`;
  }
  panelYenile();
}

// ---------- ROL BAZLI İÇERİK ----------

// 6.2.0 — association only for the 3 new reminders. No duty starts/ends from here.
async function ivts620VakaSec(sahip){
 const kim=mevcutPersonel?.auth_user_id;
 if(!kim||window.parent===window||typeof globalThis.crypto?.randomUUID!=='function') return null;
 const origin='https://necipkut.github.io';
 const istek=crypto.randomUUID();
 const data=await new Promise(resolve=>{
   let timer;
   const bitir=x=>{clearTimeout(timer);window.removeEventListener('message',al);resolve(x)};
   const al=e=>{
     const d=e.data||{};
     if(e.origin!==origin||e.source!==window.parent||d.tip!=='ivts620-vaka-cevap'||d.istek!==istek||d.kim!==kim)return;
     if(!Array.isArray(d.ids)||d.ids.length>100||d.ids.some(x=>typeof x!=='string'||!/^\d{1,20}$/.test(x)))return bitir(null);
     bitir(d);
   };
   window.addEventListener('message',al);
   timer=setTimeout(()=>bitir(null),1800);
   try{window.parent.postMessage({tip:'ivts620-vaka-iste',istek,kim},origin)}catch{bitir(null)}
 });
 if(mevcutPersonel?.id!==sahip)return undefined;
 if(!data?.ids.length)return null;
 // 6.2.0 düzeltmesi: ek pencere/Devam butonu yok.
 // Vaka kartından geçildiyse o vaka; aksi halde yalnız tek açık vaka.
 // Birden fazla açık vakada bağlam yoksa tahminde bulunma, eski çağrıyı sürdür.
 const ids=[...new Set(data.ids)];
 if(typeof data.onerilen==='string'&&ids.includes(data.onerilen))return data.onerilen;
 return ids.length===1?ids[0]:null;
}

// Versiyon 5.2 • Personel bazında icap çağrısı.
let ekip52Sahip=null, ekip52Mesgul=false;
const ekip52Secili=new Map();
async function ekip52Bagla(el,ekipler){
 const nodes=[...el.querySelectorAll('[data-ekip52-kisi]')];
 const button=el.querySelector('[data-ekip52-gonder]');
 if(!button)return;
 const sahip=mevcutPersonel?.id;
 if(ekip52Sahip!==sahip){ekip52Secili.clear();ekip52Sahip=sahip}
 const kisiler=new Map();
 for(const h of ekipler){
  for(const rol of ['er','sofor']){
   const personel_id=String(h[rol+'_personel_id']||''), ad=h[rol]?.ad_soyad;
   if(!personel_id||!ad)continue;
   const x={ekip_id:String(h.id),personel_id,rol,ad,v:String(h.vardiya)};
   kisiler.set(x.ekip_id+':'+rol,x);
  }
 }
 let durum;
 try{
  const r=await sb.rpc('ekip52_durum');
  if(r.error||!r.data)throw Error();
  durum=r.data;
 }catch{if(button.isConnected)button.textContent='Çağrı durumu alınamadı';return}
 if(!button.isConnected||mevcutPersonel?.id!==sahip)return;
 const hazir=new Map();
 for(const [key,x] of kisiler){
  const d=durum[x.personel_id];
  if(!d||Number(d.bekle)<=0)hazir.set(key,x);
 }
 for(const [key,old] of ekip52Secili){
  const now=hazir.get(key);
  if(!now||JSON.stringify(old)!==JSON.stringify(now))ekip52Secili.delete(key);
 }
 const yenile=()=>{
  const adet=ekip52Secili.size;
  button.disabled=ekip52Mesgul||adet===0;
  button.textContent=ekip52Mesgul?'Çağrı gönderiliyor…':adet?'İcap Görevi Çağrısı Yap ('+adet+' kişi)':'İcap Görevi Çağrısı Yap';
 };
 for(const n of nodes){
  const key=n.dataset.ekip52Kisi,x=kisiler.get(key),d=x&&durum[x.personel_id];
  const status=n.closest('label')?.querySelector('[data-ekip52-durum]');
  n.disabled=ekip52Mesgul||!hazir.has(key);
  n.checked=!n.disabled&&ekip52Secili.has(key);
  if(status&&d){
   const zaman=new Date(d.an).toLocaleTimeString('tr-TR',{timeZone:'Europe/Istanbul',hour:'2-digit',minute:'2-digit'});
   const metin={kabul:'Çağrı servise iletildi',kismi:'Kısmi gönderim',hata:'Gönderilemedi',bekliyor:'Sonuç bekleniyor'}[d.durum]||'Çağrı durumu';
   status.textContent=metin+' · '+zaman+(d.bekle>0?' · Tekrar çağrı kilitli':'');
  }
  n.onchange=()=>{
   if(ekip52Mesgul||!hazir.has(key))return;
   if(n.checked&&ekip52Secili.size>=4){n.checked=false;toast('En fazla 4 personel seçilebilir.');return}
   if(n.checked)ekip52Secili.set(key,x);else ekip52Secili.delete(key);
   yenile();
  };
 }
 yenile();
 button.onclick=async()=>{
  if(ekip52Mesgul||!button.isConnected||mevcutPersonel?.id!==sahip)return;
  const secim=[...ekip52Secili.values()];
  if(!secim.length||secim.length>4||new Set(secim.map(x=>x.personel_id)).size!==secim.length)return;
  ekip52Mesgul=true;yenile();nodes.forEach(n=>{n.disabled=true});
  let denendi=false;
  try{
   const vaka=await ivts620VakaSec(sahip);
   if(vaka===undefined||mevcutPersonel?.id!==sahip)return;
   const ilgili=vaka?'Otomatik ilgili vaka: #'+vaka:'Vaka bağlantısı yok; vakaya bağlı sonlandırma hatırlatması gönderilmez.';
   if(!confirm(secim.map(x=>x.ad+' ('+x.v+'. Vardiya)').join('\n')+'\n\n'+ilgili+'\n\nSeçilen personel için tüm aktif personelin kayıtlı cihazlarına çağrı bildirimi gönderilsin mi? Görev süresi başlamaz.'))return;
   denendi=true;
   const session=(await sb.auth.getSession()).data?.session;
   if(!session?.access_token){toast('Oturum doğrulanamadı. Çağrı gönderilmedi.');return}
   if(mevcutPersonel?.id!==sahip||session.user?.id!==mevcutPersonel?.auth_user_id)return;
   const gonder=async(vakaNo)=>{
    const endpoint=vakaNo?'ivts-icap-cagri-vaka':'ivts-icap-cagri';
    const response=await fetch('https://gnufozcowbsrhcxbwhkf.supabase.co/functions/v1/'+endpoint,{
     method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
     body:JSON.stringify(vakaNo?{secim,vaka_no:vakaNo}:{secim}),signal:AbortSignal.timeout(45000)
    });
    return {response,result:await response.json()};
   };
   let {response,result}=await gonder(vaka);
   // Sadece Edge'in kayıt/gönderim ÖNCESİ verdiği iki kesin vaka reddinde
   // eski akışa dön. Belirsiz ağ/gönderim/SQL hatasında asla yeniden çağırma.
   let baglantiYok=false;
   if(vaka&&response.status===409&&[
    'İlgili açık vaka veya vaka yetkiniz doğrulanamadı. Çağrı gönderilmedi.',
    'Vaka artık açık veya erişilebilir değil. Çağrı gönderilmedi.'
   ].includes(result?.msg)&&mevcutPersonel?.id===sahip&&session.user?.id===mevcutPersonel?.auth_user_id){
    baglantiYok=true;
    ({response,result}=await gonder(null));
   }
   toast((result.msg||'Çağrı sonucu alınamadı.')+(baglantiYok?' Vaka doğrulanamadığı için bağlantısız çağrı kullanıldı.':''),response.ok?'bilgi':'hata');
  }catch{toast('Çağrı sonucu belirsiz. Ekibi ayrıca teyit edin.')}
  finally{if(denendi)ekip52Secili.clear();ekip52Mesgul=false;panelYukleGecikmeli()}
 };
}

async function rolIcerikCiz(aktifler, hazirlar) {
  const el = document.getElementById('rolIcerik');
  const rol = mevcutPersonel.rol;
  let html = '';
  let bekleyenSayi = 0;
  let gorevHtml = '';

  const kendiAktif = aktifler?.find(a => a.personel_id === mevcutPersonel.id);

  // GRUP 1 — İcap Görevi Başlatan Personel: yola çıkıp henüz istasyona varmamış personel (+ kendi icap kontrollerim)
  const kolonVar = varisKolonuVar(aktifler);
  const yoldakiler = (aktifler || []).filter(a => !istasyondaMi(a, kolonVar));
  let baslatanHtml = '';
  if (yoldakiler.length > 0 || kendiAktif) {
    const kendiVardi = kendiAktif ? istasyondaMi(kendiAktif, kolonVar) : false;
    // Yalnızca yoldakiler listelenir; istasyona varanlar aşağıdaki "Aktif İcap Görevindeki Personel" panosunda görünür (tekrar yok)
    const kendiRows = yoldakiler.map(a => aktifSatirHtml(a, 'yolda', !!kendiAktif && a.id === kendiAktif.id)).join('');
    const sadeceKendim = kendiAktif && kendiVardi && yoldakiler.length === 0;
    let kontrol = '';
    if (kendiAktif) {
      const sayacStil = kendiVardi ? ' style="font-size:38px;margin:6px 0 10px"' : '';
      const banner = kendiVardi
        ? `<div style="background:#e3f6ec;border:1px solid #9fd8b9;color:#17653f;border-radius:12px;padding:12px 14px;font-size:15px;font-weight:800;text-align:center;margin-bottom:12px;line-height:1.4">✅ İstasyondasınız<br><span style="font-weight:600;font-size:13.5px">Aktif icap görevlisi olarak listelendiniz</span></div>`
        : `<div style="background:#fff3d6;border:1px solid #f1c453;color:#7a4b00;border-radius:12px;padding:12px 14px;font-size:15px;font-weight:800;text-align:center;margin-bottom:12px;line-height:1.45"><span style="font-size:20px;vertical-align:-2px">🚗</span> İstasyona gidiyorsunuz<br><span style="font-weight:600;font-size:14px">Vardığınızda “İstasyondayım” butonuna basın</span></div>`;
      const asamaHtml = kolonVar ? `<div class="asama" aria-label="İcap aşaması">
          <div class="asama-adim tamam"><div class="asama-nokta">✓</div><div class="asama-metin">Başladı<br>${esc(saatYaz(kendiAktif.baslama_zamani))}</div></div>
          <div class="asama-adim ${kendiVardi ? 'tamam' : 'simdi'}"><div class="asama-nokta">${kendiVardi ? '✓' : '🚗'}</div><div class="asama-metin">${kendiVardi ? 'İstasyonda<br>' + esc(saatYaz(kendiAktif.istasyona_varis_zamani)) : 'Yolda'}</div></div>
          <div class="asama-adim ${kendiVardi ? 'simdi' : ''}"><div class="asama-nokta">⏹</div><div class="asama-metin">Bitiş</div></div>
        </div>` : '';
      kontrol = `${asamaHtml}<div class="zaman"${sayacStil} data-baslama="${esc(kendiAktif.baslama_zamani)}">00:00:00</div>
        ${banner}
        
        <button type="button" class="icap-bitir" onclick="icapBitir('${kendiAktif.id}')">⏹ İCAP GÖREVİNİ BİTİR</button>
        <details class="manuel-kutu" id="mbDetay">
          <summary><span class="manuel-simge">🕒</span><span class="manuel-baslik">Bitiş Saatini Manuel Gir</span><span class="manuel-ok">⌄</span></summary>
          <div class="manuel-ic">
            <div class="manuel-not">Başlama: ${esc(tarihYaz(kendiAktif.baslama_zamani))} ${esc(saatYaz(kendiAktif.baslama_zamani))}. Görevin gerçekte bittiği zamanı seçin.</div>
            <div class="manuel-grup"><div class="manuel-grup-baslik">BİTİŞ</div>
              <div class="manuel-satir">
                <label><span>Tarih</span>${tarihInputHtml('mbGun', `manuelBitisOzet('${kendiAktif.id}')`)}</label>
                <label><span>Saat</span><input type="time" id="mbSaat" step="60" onchange="manuelBitisOzet('${kendiAktif.id}')"></label>
              </div>
            </div>
            <div class="manuel-ozet" id="mbOzet">Bitiş saatini seçin.</div>
            <button type="button" class="icap-bitir manuel-kaydet-bitir" onclick="icapBitirManuel('${kendiAktif.id}')">⏹ BU SAATTE BİTİR</button>
          </div>
        </details>`;
    }
    const baslik = sadeceKendim ? 'İcap Göreviniz Devam Ediyor' : 'İcap Görevi Başlatan Personel';
    const alt = sadeceKendim ? `İstasyondasınız · Başlama ${saatYaz(kendiAktif.baslama_zamani)}` : `${yoldakiler.length} personel yolda`;
    baslatanHtml = `<div class="icap-kart aktif-gorev">
      <div class="icap-ust"><div class="icap-ikon yesil"><span class="canli"></span></div>
        <div><div class="icap-baslik">${baslik}</div><div class="icap-alt">${alt}</div></div></div>
      ${!kendiAktif || kendiVardi || !kolonVar ? '' : `<button type="button" class="icap-baslat varis-oncelik" onclick="istasyondayim('${kendiAktif.id}')" style="margin-bottom:10px">📍 İSTASYONDAYIM</button>`}
      ${kendiRows ? `<div class="aktif-liste" style="margin:4px 0 12px;color:#0f172a">${kendiRows}</div>` : ''}
      ${kontrol}
    </div>`;
  }
  if (kendiAktif) {
    // Kendi icap kartı aşağıda "İcap Görevi Başlatan Personel" grubunda gösterilir
  } else {
    let baslatabilir = true; let uyari = "";
    const suAn = new Date(); const gun = suAn.getDay(); const saat = suAn.getHours();
    if (rol === 'gunduz_85') {
      if (gun >= 1 && gun <= 5 && saat >= 8 && saat < 17) { baslatabilir = false; uyari = "Mesai saatleri içindesiniz (08:00-17:00)."; }
    } else if (rol === 'gunduz_816') {
      if (gun !== 4 && saat >= 8 && saat < 17) { baslatabilir = false; uyari = "Mesai saatleri içindesiniz. Perşembe tam gün icaplısınız."; }
    } else if (mevcutPersonel.vardiya) {
      if (mevcutPersonel.vardiya === sistemAyar.aktif_vardiya) { baslatabilir = false; uyari = "Şu an nöbetçi vardiyadasınız. Asli görevinizdesiniz."; }
    }
    
    const hizliGorevler = [
      { metin: 'Yangın', resim: 'data:image/webp;base64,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' },
      { metin: 'Arama Kurtarma', resim: 'data:image/webp;base64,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' },
      { metin: 'Diğer Görevler', resim: 'data:image/webp;base64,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' }
    ];

    gorevHtml += `<style>
#icapYeni621{box-sizing:border-box;position:relative;isolation:isolate;overflow:hidden;padding:clamp(10px,3.6vw,19px);border-radius:22px;border:1px solid #176078;background:linear-gradient(130deg,#00243e,#003f50 52%,#007381);color:white;box-shadow:0 5px 14px #092e4340,inset 0 0 0 1px #ffffff20}
#icapYeni621:before{content:"";position:absolute;inset:-100px -80px auto auto;width:225px;height:190px;background:repeating-radial-gradient(ellipse,#89ffff15 0 1px,transparent 1.5px 10px);transform:rotate(35deg);border-radius:44%;z-index:-1;pointer-events:none}
#icapYeni621:after,#icapYeni621 .hizli-btn:before,#icapYeni621 .hizli-btn:after{display:none!important}
#icapYeni621 .top621{display:flex;align-items:center;gap:2.5%;font-size:clamp(15px,5vw,23px);font-weight:800;line-height:1.2;letter-spacing:-.4px}
#icapYeni621 .bell621{flex:none;width:1.95em;height:1.85em;box-sizing:border-box;padding:.28em;color:white;background:linear-gradient(#ff585b,#d00617);border:1px solid #ff9093;border-radius:32%;box-shadow:0 3px 7px #0004}
#icapYeni621 .state621{margin-left:auto;white-space:nowrap;font-size:clamp(10px,3vw,13px);letter-spacing:.3px;color:#97ffca;border:1px solid currentColor;border-radius:99px;padding:.36em .7em;background:#00c47020}
#icapYeni621.kilitli .state621{color:#ffdf9e;background:#39260b66}
#icapYeni621 .label621{display:flex;align-items:center;gap:10px;margin:14px 4px 7px;font-size:clamp(11px,3.1vw,14px);font-weight:800;letter-spacing:1.6px;color:white}
#icapYeni621 .label621:first-of-type:after{content:"";flex:1;height:1px;background:#ffffff99}
#icapYeni621 .choose621{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));align-items:stretch;margin:0}
#icapYeni621 .hizli-btn{all:unset!important;box-sizing:border-box!important;display:flex!important;flex-direction:column!important;align-items:center!important;gap:7px!important;padding:7px 0 2px!important;font:inherit!important;color:white!important;text-align:center!important;cursor:pointer!important;touch-action:manipulation!important}
#icapYeni621 .hizli-btn strong{font-size:clamp(13px,3.7vw,16px);font-weight:750;line-height:1.12}
#icapYeni621 .oval621{display:block;position:relative;width:clamp(56px,17vw,78px);aspect-ratio:1.32;border:2px solid #eefaff;border-radius:50%;background-size:100% 100%;background-color:#c1e5f8;box-shadow:0 3px 6px #00192390}
#icapYeni621 .hizli-btn.secili{color:#9effca!important}
#icapYeni621 .secili .oval621{border-color:#adffd8;box-shadow:0 0 0 2px #00d881,0 0 15px #00f388bc}
#icapYeni621 .secili .oval621:after{content:"✓";position:absolute;top:-5px;right:-2px;width:18px;line-height:18px;color:#005c3c;background:#8affbf;border-radius:50%;font:900 14px/18px sans-serif;box-shadow:0 1px 5px #003a3780}
#icapYeni621 .hizli-btn:focus-visible .oval621{outline:2px dashed white;outline-offset:5px}
#icapYeni621 .hizli-btn:disabled,#icapYeni621 .icap-baslat:disabled{opacity:.56!important;cursor:default!important}
#icapYeni621 #gorevAciklama{display:block;box-sizing:border-box;width:100%;margin:0;padding:10px 14px;min-height:44px;height:44px;line-height:22px;border-radius:22px;background:#e6f1fa;color:#162e44;border:1px solid white;font-size:16px;resize:vertical;overflow:auto}
#icapYeni621 .icap-baslat{box-sizing:border-box;position:relative;width:100%;display:flex;align-items:center;justify-content:center;gap:8px;min-height:46px;margin:10px 0 0;padding:8px 4px;color:white;font-size:clamp(14px,4.1vw,19px);line-height:1.2;font-weight:800;letter-spacing:0;border-radius:16px;background:linear-gradient(165deg,#00c774,#008540);border:1px solid #89ffc3;box-shadow:0 3px 6px #001c3044;cursor:pointer}
</style><div id="icapYeni621" class="icap-kart icap-yeni ${!baslatabilir ? 'kilitli' : ''}">
      <div class="top621"><svg class="bell621" viewBox="0 0 32 32" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" aria-hidden="true"><path d="M8 24V15a8 8 0 0 1 16 0v9M16 1v3M3 5l3 3M29 5l-3 3M1 15h3M28 15h3"/><rect x="5" y="24" width="22" height="4" rx="1"/></svg>
        <b>Yeni İcap Görevi</b>
        <span class="state621">${baslatabilir ? '● HAZIR' : '🔒 KİLİTLİ'}</span></div>
      ${!baslatabilir ? `<div class="uyari">⚠️ <span>${esc(uyari)}</span></div>` : ''}
      <section class="label621" id="tip621">GÖREV TÜRÜ SEÇİMİ</section>
      <div class="choose621" role="group" aria-labelledby="tip621">
        ${hizliGorevler.map(h => `
          <button type="button" class="hizli-btn" aria-pressed="false" data-metin="${h.metin}" ${!baslatabilir ? 'disabled' : ''} onclick="hizliAciklama(this)">
            <i class="oval621" aria-hidden="true" style="background-image:url('${h.resim}')"></i>
            <strong>${h.metin === 'Arama Kurtarma' ? 'Arama<br>Kurtarma' : h.metin === 'Diğer Görevler' ? 'Diğer<br>Görevler' : h.metin}</strong>
          </button>`).join('')}
      </div>
      <label class="label621" for="gorevAciklama">AÇIKLAMA</label>
      <textarea id="gorevAciklama" rows="2" placeholder="Açıklama (isteğe bağlı)" ${!baslatabilir ? 'disabled' : ''}></textarea>
      <button type="button" class="icap-baslat" onclick="icapBaslat()" ${!baslatabilir ? 'disabled' : ''}>▶ İCAP GÖREVİNİ BAŞLAT</button>
    </div>`;
  }

  {
    // İcap Görevli Personel paneli: tüm personel görür (nöbetçi vardiya, çağrı yapılacak ekipleri bilmelidir).
    // Ekip seçme/düzenleme yalnızca nöbet dışı vardiyanın çavuşu ve yöneticilerdedir; diğerleri salt okunur görür.
    const nobetciCavus = rol === 'vardiya_cavusu' && mevcutPersonel.vardiya === sistemAyar.aktif_vardiya;
    const salt = !yoneticiMi(rol) || nobetciCavus;
    // Herkes tüm nöbet dışı vardiyaların ekiplerini görür; değiştirme/ekleme çavuşta yalnızca kendi vardiyası için açılır
    const ilgiliHazirlar = [...(hazirlar || [])].sort((x, y) => x.vardiya - y.vardiya);
    let secilenlerHtml = '';

    if (ilgiliHazirlar && ilgiliHazirlar.length > 0) {
      ilgiliHazirlar.forEach(h => {
        const erAd = h.er?.ad_soyad || 'Silinmiş Personel';
        const soforAd = h.sofor?.ad_soyad || 'Silinmiş Personel';
        
        secilenlerHtml += `<div class="ekip-kart v${h.vardiya}">
          <div class="ekip-rozet">${h.vardiya}<small>VARDİYA</small></div>
          <div class="ekip-uyeler">
            <label class="ekip-uye" style="cursor:pointer;gap:8px;min-height:42px"><input type="checkbox" disabled data-ekip52-kisi="${esc(h.id)}:er" aria-label="${esc(erAd)} çağrı için seç" style="width:21px;height:21px;flex:none;accent-color:#b51624"><span class="ekip-uye-ikon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 16v-2a8 8 0 0 1 5-7M20 16v-2a8 8 0 0 0-5-7M9 12l1-7h4l1 7-3 2zM4 16a34 34 0 0 0 16 0l2 2v1a53 53 0 0 1-20 0v-1z"/></svg></span><div><div class="ekip-uye-rol">İTFAİYE ERİ</div><div class="ekip-uye-ad">${esc(erAd)}</div><small data-ekip52-durum style="display:block;color:#795820;font-size:10px"></small></div></label>
            <label class="ekip-uye" style="cursor:pointer;gap:8px;min-height:42px"><input type="checkbox" disabled data-ekip52-kisi="${esc(h.id)}:sofor" aria-label="${esc(soforAd)} çağrı için seç" style="width:21px;height:21px;flex:none;accent-color:#b51624"><span class="ekip-uye-ikon">${IKON.sofor}</span><div><div class="ekip-uye-rol">İTFAİYE ŞOFÖRÜ</div><div class="ekip-uye-ad">${esc(soforAd)}</div><small data-ekip52-durum style="display:block;color:#795820;font-size:10px"></small></div></label>
          </div>
          ${rol === 'super_admin' ? `<div class="ekip-islem">
            <button type="button" class="ikon-btn" title="Düzenle" onclick="hazirIcapciModalAc(${h.vardiya})">${IKON.duzenle}</button>
            <button type="button" class="ikon-btn sil" title="Sil" onclick="icapciEkipSil('${h.id}')">${IKON.sil}</button>
          </div>` : ''}
        </div>`;

      });
    } else {
      secilenlerHtml = salt ? `<div class="ekip-bos">Henüz icap ekibi seçilmedi.</div>` : `<div class="ekip-bos">Henüz icap ekibi seçilmedi.<br>İstirahat dönemi için 1 Er ve 1 Şoför seçin.</div>`;
    }

    const ekipSayi = ilgiliHazirlar?.length || 0;
    gorevHtml += `<div class="kart ekip-panel" id="ekip621">
      <style>
/* 6.2.5 | İcap Görevli Personel — açık buz mavisi ve turkuaz cam görünümü */
#ekip621{--ekip-pad:clamp(9px,3vw,18px);box-sizing:border-box;min-width:0;padding:var(--ekip-pad);border-radius:19px;border:1.5px solid transparent;border-width:1.5px 3px 3px;background:linear-gradient(155deg,#dceaf9 0%,#f4f8ff 45%,#e0edfc 100%) padding-box,linear-gradient(180deg,#24bfc3 0px,#a6f4f4 18px,#26b7bd 76px,#26b7bd 100%) border-box!important;color:#091935;box-shadow:inset 0 1px 2px #ffffffbd,0 5px 14px #234d7e2b;overflow:hidden}
#ekip621 *,#ekip621 *:before{box-sizing:border-box}
#ekip621:before,#ekip621:after,#ekip621 .ekip-kart:before,#ekip621 .ekip-kart:after{display:none}
#ekip621 svg{display:block;flex:none;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;width:20px;height:20px}
#ekip621 .panel-ust{display:flex;align-items:center;gap:9px;margin:calc(0px - var(--ekip-pad)) calc(0px - var(--ekip-pad)) 11px;padding:calc(var(--ekip-pad) + 3px) var(--ekip-pad) calc(var(--ekip-pad) + 3px);border-radius:17px 17px 15px 15px;border-bottom:1px solid #b7fffc;background:radial-gradient(ellipse at 27% 0%,#d9ffffc9,transparent 56%),linear-gradient(155deg,transparent 61%,#ffffff26 61%,#b4ffff40 75%,transparent 75%),linear-gradient(125deg,#42cad0 0%,#86ebed 44%,#1cb4bb 100%);box-shadow:inset 0 1px 2px #ffffffbd,0 3px 8px #26a8b52b}
#ekip621 .panel-ikon{display:grid;place-items:center;flex:none;width:40px;height:40px;background:linear-gradient(150deg,#23bac4,#087b8e 70%,#0c677a);border:1.5px solid #e2ffff;color:#fff;border-radius:12px;box-shadow:inset 0 1px 3px #ffffff80,0 0 6px #afffffb5,0 3px 6px #15677f40}
#ekip621 .panel-ikon svg{width:28px;height:28px;stroke:currentColor}
#ekip621 .panel-ust-metin{min-width:0;flex:1;border-left:1px solid #087b8c55;padding-left:9px}
#ekip621 .panel-baslik{font:800 clamp(16px,4.5vw,20px)/1.18 system-ui;color:#071931!important;letter-spacing:-.4px}
#ekip621 .panel-alt{font:550 clamp(11px,3vw,14px)/1.25 system-ui;color:#132e42!important;margin:3px 0 0}
#ekip621 .rozet{display:flex;align-items:center;gap:4px;border:1px solid #ddffff;border-radius:30px;color:#06394a;background:linear-gradient(165deg,#e1ffff,#9ae8ec);padding:5px 8px;white-space:nowrap;font:750 12px/1.2 system-ui;flex:none;box-shadow:inset 0 1px 2px #ffffffa6,0 3px 6px #1268773a}
#ekip621 .rozet svg{width:16px;height:16px}
#ekip621 .ekip-kart{--ink:#a20c24;--end:#5f0014;--tint:#ffd9e0;--stripe:#fa314b;--num:white;display:flex;align-items:stretch;gap:0;background:linear-gradient(155deg,#fafdff 0%,#f0f5ff 58%,#e2eefc 100%)!important;color:#101a33;border:1.5px solid #ffffff;border-radius:15px;padding:0;margin:0 0 10px;overflow:hidden;box-shadow:inset 0 0 2px #ffffff,0 5px 9px #265b9940,0 1px 2px #6685ab33}
#ekip621 .ekip-kart.v2{--ink:#805500;--end:#9c6600;--stripe:#ffe26b;--tint:#fff1bd;--num:#211a04}
#ekip621 .ekip-kart.v3{--ink:#1856a4;--end:#05204d;--stripe:#0a87fa;--tint:#d5eaff}
#ekip621 .ekip-rozet{--start:var(--ink);display:flex;align-items:center;justify-content:center;flex-direction:column;position:relative;inset:auto;flex:0 0 clamp(52px,15vw,80px);height:auto;width:auto;min-width:0;align-self:stretch;padding:10px 0 14px;margin:0;border-radius:0;box-shadow:inset 1px 1px 4px #ffffff73,inset -1px -1px 3px #17264122;font:850 clamp(24px,7vw,34px)/1.15 system-ui;color:var(--num)!important;background:radial-gradient(ellipse at 17% 0%,#ffffff3b 0%,transparent 55%),linear-gradient(153deg,transparent 77%,var(--stripe) 77% 85%,transparent 85%),linear-gradient(145deg,var(--start),var(--end))!important}
#ekip621 .v2 .ekip-rozet{--start:#e6b616}
#ekip621 .ekip-rozet small{color:inherit;opacity:1;letter-spacing:0;margin:2px 0;font:800 clamp(10px,2.7vw,13px)/1.2 system-ui}
#ekip621 .ekip-uyeler{flex:1;min-width:0;display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:1fr 1fr;justify-content:stretch;gap:0;padding:3px 9px}
#ekip621 .ekip-uye{display:flex;align-items:center;min-width:0;margin:0;padding:6px 0;text-align:left}
#ekip621 .ekip-uye+.ekip-uye{border-top:1px solid #b4c7e07d}
#ekip621 .ekip-uye input{margin:0;cursor:pointer}
#ekip621 .ekip-uye input:disabled{cursor:default}
#ekip621 .ekip-uye-ikon{display:grid;place-items:center;width:29px;height:29px;flex:none;border-radius:50%;color:var(--ink);background:var(--tint);box-shadow:inset 0 1px 2px #ffffffb0;border:1px solid #ffffff66}
#ekip621 .ekip-uye>div{min-width:0;overflow-wrap:anywhere}
#ekip621 .ekip-uye-rol,#ekip621 .ekip-uye-ad{white-space:normal;overflow:visible;text-overflow:clip;letter-spacing:0}
#ekip621 .ekip-uye-rol{font:750 clamp(10px,2.7vw,12px)/1.2 system-ui;color:#48536a}
#ekip621 .ekip-uye-ad{font:750 clamp(14px,3.8vw,17px)/1.22 system-ui;color:#0a1630;margin-top:2px}
#ekip621 .ekip-islem{display:grid;grid-template-rows:1fr 1fr;align-items:center;gap:4px;padding:4px 7px 4px 0}
#ekip621 .ikon-btn{display:grid;place-items:center;padding:0;margin:0;width:36px;height:36px;background:linear-gradient(145deg,#f2f8ff,#bddcfb);color:#14234a;border:1px solid #daeaff;border-radius:11px;box-shadow:inset 0 1px 2px #ffffffc2,0 2px 4px #457ab33d}
#ekip621 .ikon-btn.sil{color:#bf102c;background:linear-gradient(145deg,#fff2f5,#ffc6d2);border-color:#ffe2e8;box-shadow:inset 0 1px 2px #ffffffbf,0 2px 4px #bc58602e}
#ekip621 .ekip-bos{background:#ffffffdf;color:#193249;padding:12px;border-radius:10px;margin-bottom:10px}
#ekip621 [data-ekip52-gonder],#ekip621 .ekip-degistir{display:flex;justify-content:center;align-items:center;gap:7px;width:100%;height:auto;min-height:46px;margin:0;padding:9px 6px;cursor:pointer;color:white;border:1.5px solid #c5faff;border-radius:13px;font:750 clamp(14px,3.85vw,17px)/1.25 system-ui;text-align:center;white-space:normal;background:radial-gradient(ellipse at 50% 0%,#55d7ff75,transparent 70%),linear-gradient(158deg,#118aff 0%,#0762d7 45%,#032d81 100%);box-shadow:inset 0 1px 2px #ffffff85,inset 0 -1px 2px #70e3ff,0 0 6px #32b9ff60,0 4px 8px #0749a448}
#ekip621 [data-ekip52-gonder]{margin:14px 0 0;border-color:#ffdfe8;background:radial-gradient(ellipse at 38% 0%,#ff89915c,transparent 60%),linear-gradient(154deg,#ff3043 0%,#d60826 44%,#82031b 100%);box-shadow:inset 0 1px 2px #ffffff85,inset 0 -1px 2px #ff8ca4,0 0 7px #ff537863,0 4px 8px #aa092f40}
#ekip621 [data-ekip52-gonder]:disabled{opacity:1;cursor:default;filter:saturate(.88);box-shadow:inset 0 1px 2px #ffffff85,0 0 5px #ff53784d,0 3px 7px #aa092f30}
#ekip621 [data-ekip52-gonder]+.ekip-degistir{margin-top:9px}
#ekip621 [data-ekip52-gonder]:before{content:"";flex:none;width:23px;height:23px;background:center/contain no-repeat url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32' fill='none' stroke='white' stroke-width='2.2' stroke-linecap='round'%3E%3Cpath d='M8 24V15a8 8 0 0 1 16 0v9M16 1v3M3 5l3 3M29 5l-3 3M1 15h3M28 15h3'/%3E%3Crect x='5' y='24' width='22' height='4' rx='1'/%3E%3C/svg%3E")}
#ekip621 [data-ekip52-gonder]::after,#ekip621 .ekip-degistir::after{content:none;display:none}
@media(max-width:390px){
 #ekip621 .ekip-uyeler{padding:3px 6px}
 #ekip621 .ekip-uye{gap:5px!important}
 #ekip621 .ekip-uye-ikon{width:23px;height:23px}
 #ekip621 .ekip-uye-ikon svg{width:17px;height:17px}
 #ekip621 .panel-ust{gap:6px}
 #ekip621 .panel-ikon{width:32px;height:32px}
 #ekip621 .panel-ikon svg{width:23px;height:23px}
 #ekip621 .rozet{padding:5px 6px;font-size:11px}
 #ekip621 .rozet svg{display:none}
}
      </style>
      <div class="panel-ust"><div class="panel-ikon"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="7" r="3"/><path d="M6 20v-2a6 5 0 0 1 12 0v2M6 6a2.5 2.5 0 1 0 0 5M18 6a2.5 2.5 0 1 1 0 5M1 18v-1a4 4 0 0 1 4-4M23 18v-1a4 4 0 0 0-4-4"/></svg></div>
        <div class="panel-ust-metin"><div class="panel-baslik">İcap Görevli Personel</div><div class="panel-alt">Nöbet dışı vardiyaların icap ekipleri</div></div>
        ${ekipSayi > 0 ? `<span class="rozet r-yesil"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="7" r="3"/><path d="M6 20v-2a6 5 0 0 1 12 0v2M6 6a2.5 2.5 0 1 0 0 5M18 6a2.5 2.5 0 1 1 0 5M1 18v-1a4 4 0 0 1 4-4M23 18v-1a4 4 0 0 0-4-4"/></svg>${ekipSayi} ekip</span>` : ''}</div>
      ${secilenlerHtml}
      ${ekipSayi ? '<button type="button" disabled data-ekip52-gonder>Çağrı kontrol ediliyor…</button>' : ''}
      ${salt ? '' : `<button type="button" class="ekip-degistir" onclick="hazirIcapciModalAc()">${IKON.ekip}<span>İcap Görevli Personel Ekle</span></button>`}
    </div>`;
  }

  if (yoneticiMi(rol)) {
    let query = sb.from('icap_gorevleri').select('*, personel:personel_id(ad_soyad, rol, vardiya, kadro)').eq('durum', 'onay_bekliyor');
    if (rol === 'vardiya_cavusu') query = query.eq('vardiya', mevcutPersonel.vardiya);
    let { data: bekleyenler } = await query;
    // Vardiya çavuşu yalnızca Er/Şoför icaplarını onaylar; çavuş icaplarını (kendisininki dahil) Grup Amiri onaylar
    // Süper adminin görev kararı yalnız Grup Amirine aittir.
    if (rol !== 'grup_amiri') bekleyenler = (bekleyenler || []).filter(b => b.personel && b.personel.rol !== 'super_admin');
    if (rol === 'vardiya_cavusu') bekleyenler = (bekleyenler || []).filter(b => b.personel?.rol !== 'vardiya_cavusu');
    let bHtml = '';
    if (bekleyenler && bekleyenler.length > 0) {
      bekleyenSayi += bekleyenler.length;
      bekleyenler.forEach(b => {
        let ekBilgi = '';
        const aralik = b.bitis_zamani ? `${tarihYaz(b.baslama_zamani)} ${saatYaz(b.baslama_zamani)} → ${tarihYaz(b.bitis_zamani)} ${saatYaz(b.bitis_zamani)}` : '';

        bHtml += `<div class="onay-item">
          <div class="onay-ust"><div><div class="hucre-isim">${esc(b.personel.ad_soyad)}</div><div class="hucre-alt">${esc(rolGoster(b.personel.rol))} ${kadroRozet(b.personel.kadro)}</div>
            ${aralik ? `<div class="hucre-alt" style="margin-top:4px">${esc(aralik)}</div>` : ''}${b.gorev_aciklamasi ? `<div class="hucre-alt">${esc(b.gorev_aciklamasi)}</div>` : ''}</div>
            <div style="text-align:right"><span class="rozet r-turuncu">${dkYaz(b.toplam_dakika)}</span>${ekBilgi}</div></div>
          <div class="onay-btnler"><button type="button" class="btn btn-success" onclick="onayla('${b.id}', 'icap')">✓ Onayla</button><button type="button" class="btn btn-danger" onclick="reddet('${b.id}', 'icap')">✕ Reddet</button></div></div>`;
      });
    } else { bHtml = '<div class="bos">Onay bekleyen icap yok.</div>'; }
    html += `<div class="kart" id="onayIcapKart">${baslikHtml('⏳', 'Onay Bekleyen İcaplar', bekleyenler && bekleyenler.length ? `<span class="rozet r-turuncu">${bekleyenler.length}</span>` : '')}${bHtml}</div>`;

    // 6.1.6: Eksi/normal bakiye ve vardiya ayrımı olmadan izin kararları yalnız Grup Amiri.
    if (rol === 'grup_amiri') {
    let { data: izinler } = await sb.from('icap_izin_talepleri').select('*, personel:personel_id(ad_soyad, vardiya, rol, kadro)').eq('durum', 'onay_bekliyor').order('izin_tarihi', { ascending: true });
    izinler = (izinler || []).filter(b => b.personel);
    let iHtml = '';
    
    if (izinler && izinler.length > 0) {
      bekleyenSayi += izinler.length;
      // Her talep için bakiye ve çakışma verileri paralel getirilir (eskiden talep başına sırayla 3 sorgu)
      const ekVeri = await Promise.all(izinler.map(b => Promise.all([
        sb.from('icap_gorevleri').select('*').eq('personel_id', b.personel_id).eq('durum', 'onaylandi'),
        sb.from('icap_izin_talepleri').select('*').eq('personel_id', b.personel_id).eq('durum', 'onaylandi'),
        izinCakismalariGetir(b.personel_id, b.personel.vardiya, b.izin_tarihi, b.talep_edilen_dakika, b.id)
      ])));
      
      for (const [sira, b] of izinler.entries()) {
        const [{ data: pIcaps }, { data: pIzins }, cakisanlar] = ekVeri[sira];
        const pBakiye = bakiyeHesapla(pIcaps, pIzins, b.personel.kadro, yilOf(b.izin_tarihi));
        
        const isciMi = izinGunluk(b.personel.kadro);
        const talepMetin = isciMi ? `${gunYaz(b.talep_edilen_dakika / IZIN_GUN_DK)} (${dkYaz(b.talep_edilen_dakika)})` : dkYaz(b.talep_edilen_dakika);
        const sonraMetin = dkYaz(pBakiye.kalanDk - b.talep_edilen_dakika);
        const sonraEksi = (pBakiye.kalanDk - b.talep_edilen_dakika) < 0;
        const mevcutMetin = dkYaz(pBakiye.kalanDk);
        const pazarOnay = pazarKurali(b.personel.kadro) ? pazarGunleri(b.izin_tarihi, b.talep_edilen_dakika) : [];
        const pazarHtml = pazarOnay.length ? `<div class="izin-cakisma" style="margin:10px 0 0;background:#fde7ea;color:#9a0c23;border-color:#f4c7cc">🚫 <b>Pazar günü:</b> İşçi personelin izin günleri Pazar gününü kapsıyor (${pazarOnay.map(tarihTR).join(', ')}).</div>` : '';
        const cakismaHtml = cakisanlar.length ? `<div class="izin-cakisma" style="margin:10px 0 0">⚠️ <b>Çakışma:</b> Aynı vardiyadan başka personel de bu tarihlerde izinli/izin talebinde.<br>${cakismaSatirlari(cakisanlar)}</div>` : '';

        iHtml += `<div class="onay-item" style="border-left-color:var(--violet)">
          <div class="onay-ust">
            <div>
              <div class="hucre-isim">${esc(b.personel.ad_soyad)}</div>
              <div class="hucre-alt">Tarih: ${esc(izinAraligiYazi(b.izin_tarihi, b.talep_edilen_dakika))} ${kadroRozet(b.personel.kadro)} ${b.eksi_bakiye_mi ? '<span class="rozet r-kirmizi">Eksi Bakiye</span>' : ''}</div>
            </div>
            <span class="rozet r-mor">Talep: ${talepMetin}</span>
          </div>
          
          ${Array.isArray(b.secilen_icaplar) && b.secilen_icaplar.length ? `<div style="margin-top:10px;padding:9px 12px;background:#f0f9ff;border:1px solid #bae6fd;border-radius:10px;font-size:12.5px;line-height:1.55;color:#0c4a6e"><b>🧾 Seçilen icaplar:</b><br>${b.secilen_icaplar.map(s => { const ic = (pIcaps || []).find(x => x.id === s.icap_id); return ic ? `• ${esc(tarihYaz(ic.baslama_zamani))} ${esc(saatYaz(ic.baslama_zamani))}${ic.bitis_zamani ? '–' + esc(saatYaz(ic.bitis_zamani)) : ''} · <b>${dkYaz(s.dk)}</b>${s.dk < ic.toplam_dakika ? ' (icabın bir kısmı)' : ''}` : '• (icap kaydı bulunamadı)'; }).join('<br>')}</div>` : ''}
          ${b.aciklama && String(b.aciklama).trim() ? `<div style="margin-top:10px;padding:9px 12px;background:#f5f3ff;border:1px solid #ddd6fe;border-radius:10px;font-size:13px;line-height:1.45;color:#3b2a74"><b>💬 Açıklama:</b> ${esc(b.aciklama)}</div>` : ''}
          <div style="margin-top:10px; font-size:12px;">
            <div style="display:flex; justify-content:space-between; margin-bottom:12px;">
               <span>Mevcut hak:</span> <b>${mevcutMetin}</b>
            </div>
            <div class="dokum-satir sonra ${sonraEksi ? 'eksi' : ''}"><span>Onaylanırsa kalan:</span><b>${sonraMetin}</b></div>
          </div>

          ${pazarHtml}${cakismaHtml}
          <div class="onay-btnler"><button type="button" class="btn btn-success" onclick="onayla('${b.id}', 'izin')">✓ Onayla</button><button type="button" class="btn btn-danger" onclick="reddet('${b.id}', 'izin')">✕ Reddet</button></div>
        </div>`;
      }
    } else { iHtml = '<div class="bos">Onay bekleyen izin talebi yok.</div>'; }
    html += `<div class="kart" id="onayIzinKart">${baslikHtml('📅', 'Onay Bekleyen İzinler', izinler && izinler.length ? `<span class="rozet r-mor">${izinler.length}</span>` : '')}${iHtml}</div>`;
    }
  }

  el.innerHTML = html;
  hizliIslemleriCiz(rol, bekleyenSayi, !kendiAktif);
  const gk = document.getElementById('icapGorevKart');
  const b1 = document.getElementById('icapBaslatanKart');
  const pano = document.getElementById('aktifIcapPano');
  const grup = document.getElementById('icapGrup');
  if (b1 && grup) {
    // Sıra: 1) İcap Görevi Başlatan Personel  2) Aktif icap panosu  3) diğer kartlar (Yeni İcap Görevi vb.)
    const _formDurum = formDurumKaydet();
    b1.innerHTML = baslatanHtml;
    if (gk) gk.innerHTML = gorevHtml;
    formDurumYukle(_formDurum);
    if (baslatanHtml) grup.append(b1, pano, gk); else grup.append(pano, gk, b1);
  } else if (gk) {
    gk.innerHTML = baslatanHtml + gorevHtml; // eski index.html ile de panel kaybolmasın
  }
  // Ekip butonları icapGorevKart içine yerleştirildikten sonra bağlanır.
  if (gk) void ekip52Bagla(gk,hazirlar||[]);
  sayacGuncelle();
}

// ---------- HIZLI İŞLEMLER ----------
const IKON = {
  er: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/></svg>',
  sofor: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/><path d="M12 14.5V21M9.8 11 3.4 9.8M14.2 11l6.4-1.2"/></svg>',
  duzenle: '<svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
  sil: '<svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6"/></svg>',
  izin: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M9 16l2 2 4-4"/></svg>',
  ekip: '<svg viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/></svg>',
  onay: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/></svg>',
  izinOnay: '<svg viewBox="0 0 24 24"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>',
  rapor: '<svg viewBox="0 0 24 24"><path d="M3 3v18h18"/><path d="M8 17V9M13 17V5M18 17v-6"/></svg>',
  bakiye: '<svg viewBox="0 0 24 24"><rect x="2" y="6" width="20" height="14" rx="2"/><path d="M2 10h20M16 15h2"/></svg>',
  log: '<svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/></svg>',
  yedek: '<svg viewBox="0 0 24 24"><path d="M12 3v12m0 0-4-4m4 4 4-4"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>',
  admin: '<svg viewBox="0 0 24 24"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94z"/></svg>',
  ayar: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h0a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h0a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v0a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>'
};

function nobetCiz() {
  const v = sistemAyar.aktif_vardiya;
  const chips = document.getElementById('nobetChips');
  if (chips) chips.innerHTML = [1, 2, 3].map(n => `<div class="nobet-chip ${n === v ? 'aktif' : ''}" title="${n}. Vardiya">${n}</div>`).join('');
  const t = document.getElementById('nobetTarih');
  if (t) t.innerText = new Date().toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' });
}

let acikPanel = null;

function panelAc(kaynakId, baslik) {
  if (!document.getElementById(kaynakId)) return toast("Bu bölüm şu an görüntülenemiyor.");
  document.getElementById('panelModal')?.remove();
  acikPanel = { kaynakId, baslik };
  const html = `<div class="modal aktif" id="panelModal" onclick="if(event.target===this)panelKapat()"><div class="modal-content" style="max-width:560px">
    <div class="modal-baslik"><h3>${esc(baslik)}</h3><button type="button" class="btn btn-outline btn-sm" onclick="panelKapat()">Kapat ✕</button></div>
    <div id="panelModalGovde" class="panel-govde"></div>
  </div></div>`;
  document.body.insertAdjacentHTML('beforeend', html);
  panelYenile();
  if(kaynakId==='logPenceresi') panelYukleGecikmeli(0);
  if (navigator.vibrate) navigator.vibrate(10);
}

function panelKapat() {
  acikPanel = null;
  document.getElementById('panelModal')?.remove();
}

function panelYenile() {
  if (!acikPanel) return;
  const govde = document.getElementById('panelModalGovde');
  const kaynak = document.getElementById(acikPanel.kaynakId);
  if (govde && kaynak) govde.innerHTML = kaynak.innerHTML;
}

let manuelKullanabilir627 = false;
const bakiyeOzetYetki627 = () => mevcutPersonel?.aktif === true && mevcutPersonel.rol === 'grup_amiri';
function hizliIslemleriCiz(rol, bekleyenSayi, manuelAcik) {
  manuelKullanabilir627 = !!manuelAcik;
  const eskiManuel = document.getElementById('manuel627');
  if (eskiManuel && (!manuelKullanabilir627 || eskiManuel.dataset.sahip !== String(mevcutPersonel?.id))) eskiManuel.remove();
  const eskiOzet = document.getElementById('bakiyeOzet627');
  if (eskiOzet && (!bakiyeOzetYetki627() || eskiOzet.dataset.sahip !== String(mevcutPersonel?.id))) eskiOzet.remove();
  const kutu = document.getElementById('hizliIslemler');
  if (!kutu) return;
  const yonetici = yoneticiMi(rol);
  const tuslar = [];
  const ekle = (renk, ikon, metin, onclick, sayac = 0) => tuslar.push({ renk, ikon, metin, onclick, sayac });

  if (manuelKullanabilir627) ekle('a-turuncu', '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2M3 4v5h5"/></svg>', 'Manuel İcap Girişi', 'manuelAc627()');
  ekle('a-yesil', IKON.bakiye, 'Bakiyem', "panelAc('kisiselBakiyeKart','İcap Bakiyem')");
  ekle('a-mor', IKON.izin, 'İzin Talebi', 'izinModalAc()');
  if (bakiyeOzetYetki627()) ekle('a-lacivert', IKON.bakiye, 'Tüm Personel Bakiye Dökümü', 'tumBakiyeAc627()');
  if (yonetici) {
    const icapSay = document.querySelectorAll('#onayIcapKart .onay-item').length;
    const izinSay = document.querySelectorAll('#onayIzinKart .onay-item').length;
    ekle('a-turuncu', IKON.onay, 'İcap Onayları', "panelAc('onayIcapKart','Onay Bekleyen İcaplar')", icapSay);
    if (rol === 'grup_amiri') ekle('a-kehribar', IKON.izinOnay, 'İzin Onayları', "panelAc('onayIzinKart','Onay Bekleyen İzinler')", izinSay);
    ekle('a-pembe', IKON.rapor, 'Raporlar', 'raporModalAc()');
    ekle('a-yesil', IKON.rapor, 'Memur Çizelgesi', 'cizelgeListeAc()');
    if (bakiyeYetki617()) ekle('a-lacivert', IKON.bakiye, 'Bakiye Yönetimi', 'bakiyeAc617()');
  }
  ekle('a-lacivert', IKON.log, 'Sistem Hareketleri', "panelAc('logPenceresi','Sistem Hareketleri')");
  if (yonetici) ekle('a-petrol', IKON.yedek, 'Buluta Yedekle', 'veriYedekle()');
  if (rol === 'super_admin') {
    ekle('a-kirmizi', IKON.admin, 'Yönetim Paneli', 'adminPaneliAc()');
    ekle('a-lacivert', IKON.ayar, 'Sistem Ayarları', "adminPaneliAc('ayarlar')");
  }

  const butonlar = tuslar.map(t => {
    const sayacHtml = (t.sayac && t.sayac > 0) ? `<div class="aksiyon-sayac">${t.sayac}</div>` : '';
    // 6.2.8 — Yalnız manuel giriş: ilk sırada, tam genişlikte eski turuncu görünüm.
    const manuelStil628 = t.onclick === 'manuelAc627()' ? ' style="grid-column:1 / -1;flex-direction:row;min-height:46px;padding:11px 8px;font-size:clamp(16px,4.1vw,19px);font-weight:800;--g1:linear-gradient(168deg,#ff991b,#d44b00);--sh:rgba(212,75,0,.24);border:1px solid #ffcc81;"' : '';
    return `<button type="button" class="aksiyon-btn ${t.renk}"${manuelStil628} onclick="${t.onclick}">${sayacHtml}${t.ikon}<span>${t.metin}</span></button>`;
  }).join('');

  kutu.innerHTML = `<div class="hizli-islem-kart">
    <div class="hizli-islem-baslik">Hızlı İşlemler <span>${esc(rolGoster(rol))}</span></div>
    <div class="aksiyon-grid">${butonlar}</div>
  </div>`;
}

// 6.2.7 — Normal görev başlatmadan ayrı geçmiş kayıt formu ve salt okunur bakiye özeti.
function manuelAc627() {
  if (!manuelKullanabilir627 || mevcutPersonel?.aktif !== true) return toast('Aktif icap sırasında geçmiş kayıt açılamaz.');
  if (document.getElementById('manuel627')) return;
  const m = document.createElement('div');
  m.id = 'manuel627'; m.className = 'modal aktif'; m.dataset.sahip = String(mevcutPersonel.id);
  m.innerHTML = `<div class="modal-content" role="dialog" aria-modal="true" aria-labelledby="manuelBaslik627" style="max-width:560px">
    <style>
      #manuel627 .m627-not{padding:12px;background:#e9f2f7;border-left:4px solid #476d87;border-radius:10px;color:#29465b;font-size:13px;line-height:1.45;margin-bottom:12px}
      #manuel627 .manuel-ic{padding:0;background:transparent}
      #manuel627 .manuel-grup{border:1px solid #dce6ee;border-radius:12px;background:#f6f9fc;padding:10px;margin:0 0 8px}
      #manuel627 .manuel-grup-baslik{color:#264c65;font-weight:800;font-size:12px;letter-spacing:.5px;margin-bottom:7px}
      #manuel627 .manuel-satir{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:8px}
      #manuel627 .manuel-satir label{min-width:0;display:block;font-size:12px;font-weight:650;color:#324a5e}
      #manuel627 .manuel-satir input,#manuel627 select,#manuel627 textarea{box-sizing:border-box;width:100%;min-width:0;min-height:42px;font:inherit;font-size:16px;color:#192e40;border:1px solid #c9d7e2;border-radius:9px;background:white;padding:8px}
      #manuel627 .m627-alan{display:block;font-size:13px;font-weight:750;color:#29465b;margin:10px 0}
      #manuel627 .m627-alan>span{display:block;margin-bottom:5px}
      #manuel627 .m627-kaydet{width:100%;min-height:46px;border:1px solid #3c6981;border-radius:12px;background:linear-gradient(135deg,#325a72,#193b51);color:white;font-size:15px;font-weight:800;margin-top:10px}
      #manuel627 .manuel-ozet{margin:10px 0;padding:10px;border-radius:9px;background:#eaf1f5;color:#29465b;font-size:13px;font-weight:700}
      #manuel627 .manuel-ozet.hata{color:#ad1a2e;background:#fff0f1}#manuel627 .manuel-ozet.tamam{color:#08674e;background:#e9f7f0}
    </style>
    <div class="modal-baslik"><h3 id="manuelBaslik627">Geçmiş İcap Kaydı</h3><button type="button" class="btn btn-outline btn-sm" data-kapat627>Kapat ✕</button></div>
    <div class="m627-not"><b>Yalnızca tamamlanmış görevler içindir.</b><br>İcap görevini zamanında başlatmayı veya bitirmeyi unuttuysanız geçmiş tarih ve saatleri girin. Normal icap başlatmak için ana ekrandaki yeşil butonu kullanın.</div>
    <div class="manuel-ic">
      <div class="manuel-grup"><div class="manuel-grup-baslik">BAŞLAMA</div><div class="manuel-satir">
        <label><span>Tarih</span>${tarihInputHtml('mnGunB','manuelOzetGuncelle()')}</label>
        <label><span>Saat</span><input type="time" id="mnSaatB" step="60" onchange="manuelOzetGuncelle()"></label>
      </div></div>
      <div class="manuel-grup"><div class="manuel-grup-baslik">BİTİŞ</div><div class="manuel-satir">
        <label><span>Tarih</span>${tarihInputHtml('mnGunS','manuelOzetGuncelle()')}</label>
        <label><span>Saat</span><input type="time" id="mnSaatS" step="60" onchange="manuelOzetGuncelle()"></label>
      </div></div>
      <label class="m627-alan"><span>Görev türü (isteğe bağlı)</span><select id="mnTur627"><option value="">Seçiniz</option><option>Yangın</option><option>Arama Kurtarma</option><option>Diğer Görevler</option></select></label>
      <label class="m627-alan"><span>Açıklama (isteğe bağlı)</span><textarea id="mnAciklama627" rows="2" placeholder="Geçmiş görevin açıklaması"></textarea></label>
      <div class="manuel-ozet" id="mnOzet" aria-live="polite">Başlama ve bitiş saatini seçin.</div>
      <button type="button" class="m627-kaydet" onclick="icapManuelKaydet()">✓ Geçmiş İcap Kaydını Kaydet</button>
    </div>
  </div>`;
  m.addEventListener('click',e=>{if((e.target===m||e.target.closest('[data-kapat627]'))&&!_kilitler.has('manuelKaydet'))m.remove();});
  document.body.appendChild(m);
}

async function tumBakiyeAc627() {
  if (!bakiyeOzetYetki627()) return toast('Bu ekran yalnızca grup amirine açıktır.');
  if (document.getElementById('bakiyeOzet627')) return;
  const sahip=mevcutPersonel.id, kimlik=mevcutPersonel.auth_user_id;
  const m=document.createElement('div');m.className='modal aktif';m.id='bakiyeOzet627';m.dataset.sahip=String(sahip);
  m.innerHTML=`<div class="modal-content" role="dialog" aria-modal="true" aria-labelledby="bakiyeBaslik627" style="max-width:560px">
    <style>
      #bakiyeOzet627 .b627-ust{display:flex;justify-content:space-between;align-items:center;gap:8px;background:#eaf4fb;color:#204564;border:1px solid #d0e3f1;border-radius:10px;padding:10px 12px;margin-bottom:10px;font-size:13px;font-weight:800}
      #bakiyeOzet627 .b627-liste{border:1px solid #dfe7ed;border-radius:13px;overflow:hidden}
      #bakiyeOzet627 .b627-satir{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:9px;padding:11px 9px;color:#162a3d;font-size:14px;font-weight:650;background:white}
      #bakiyeOzet627 .b627-satir:nth-child(odd){background:#f5f8fc}
      #bakiyeOzet627 .b627-satir+.b627-satir{border-top:1px solid #e6edf2}
      #bakiyeOzet627 .b627-satir>span{min-width:0;overflow-wrap:anywhere}
      #bakiyeOzet627 .b627-satir>b{font-size:13px;line-height:1.35;white-space:nowrap;font-variant-numeric:tabular-nums;background:#e4f4ed;color:#126344;padding:6px 8px;border-radius:8px;text-align:right}
      #bakiyeOzet627 .b627-satir>b.eksi{color:#a51a2f;background:#fff0f1}#bakiyeOzet627 .b627-satir>b.sifir{color:#516477;background:#e8eef4}
      #bakiyeOzet627 .b627-satir.b627-baslik{background:#203e60;color:white;font-size:12px;font-weight:750}
    </style>
    <div class="modal-baslik"><h3 id="bakiyeBaslik627">Tüm Personel Bakiye Dökümü</h3><button type="button" class="btn btn-outline btn-sm" data-kapat627>Kapat ✕</button></div>
    <div data-govde627 aria-live="polite">Bakiyeler yükleniyor…</div>
  </div>`;
  m.addEventListener('click',e=>{if(e.target===m||e.target.closest('[data-kapat627]'))m.remove();});
  document.body.appendChild(m);
  const govde=m.querySelector('[data-govde627]');
  const halen=()=>m.isConnected&&bakiyeOzetYetki627()&&mevcutPersonel.id===sahip&&mevcutPersonel.auth_user_id===kimlik;
  let r;
  try{r=await sb.rpc('ivts627_bakiye_ozeti');}catch(_){r={error:true};}
  if(!halen()){m.remove();return;}
  if(r.error||!Number.isInteger(r.data?.yil)||!Array.isArray(r.data?.personeller)){govde.textContent='Bakiye dökümü alınamadı. Kapatıp tekrar açın.';return;}
  const kisiler=r.data.personeller;
  if(!kisiler.every(p=>typeof p.ad==='string'&&Number.isFinite(p.bakiye_dk))){govde.textContent='Bakiye dökümü doğrulanamadı.';return;}
  kisiler.sort((a,b)=>a.ad.localeCompare(b.ad,'tr-TR'));
  govde.innerHTML=`<div class="b627-ust"><span>${r.data.yil} · Kalan İcap Bakiyesi</span><span>${kisiler.length} personel</span></div>
    ${kisiler.length?`<div class="b627-liste"><div class="b627-satir b627-baslik"><span>Personel</span><span>Bakiye</span></div>${kisiler.map(p=>`<div class="b627-satir"><span>${esc(p.ad)}</span><b class="${p.bakiye_dk<0?'eksi':p.bakiye_dk===0?'sifir':''}">${esc(dkYaz(p.bakiye_dk))}</b></div>`).join('')}</div>`:'<div class="bos">Aktif personel bulunamadı.</div>'}`;
}

// 6.1.7 — Yetkili bakiye yönetimi. İzin akışı ve mevcut hesaplama değiştirilmez.
const bakiyeYetki617 = () => mevcutPersonel?.aktif === true && (
  mevcutPersonel.rol === 'grup_amiri' ||
  (mevcutPersonel.rol === 'super_admin' && String(mevcutPersonel.ad_soyad||'').trim().replace(/[İı]/g,'i').toLowerCase()==='necip kut')
);
function bakiyeTr617(z){
  const t=new Date(z);
  return Number.isFinite(t.getTime())?new Intl.DateTimeFormat('tr-TR',{timeZone:'Europe/Istanbul',dateStyle:'short',timeStyle:'short'}).format(t):'—';
}
function bakiyeInput617(z){
  if(!z)return '';
  const d=new Date(z);if(!Number.isFinite(d.getTime()))return '';
  return new Date(d.getTime()+10800000).toISOString().slice(0,19);
}
function bakiyeISO617(z){
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(z||''))return null;
  const d=new Date(z+'+03:00');return Number.isFinite(d.getTime())?d.toISOString():null;
}
let bakiyeSira617=0;
function bakiyeKapat617(){
  ++bakiyeSira617;document.getElementById('bakiye617')?.remove();
}
async function bakiyeAc617(){
  if(!bakiyeYetki617())return toast('Bakiye yönetimi yetkiniz yok.');
  if(document.getElementById('bakiye617'))return;
  const sahip=mevcutPersonel.id;
  const {data:yetki,error:yetkiHata}=await sb.rpc('ivts617_bakiye_yetki');
  if(yetkiHata||yetki!==true)return toast('Bakiye yönetimi yetkisi doğrulanamadı.');
  if(!bakiyeYetki617()||mevcutPersonel.id!==sahip||document.getElementById('bakiye617'))return;
  const {data:kisiler,error}=await sb.from('personel').select('id,ad_soyad,kadro').eq('aktif',true).order('ad_soyad');
  if(!bakiyeYetki617()||mevcutPersonel.id!==sahip||document.getElementById('bakiye617'))return;
  if(error||!kisiler?.length)return toast('Personel listesi alınamadı.');
  const m=document.createElement('div');m.className='modal aktif';m.id='bakiye617';
  m.innerHTML=`<div class="modal-content" style="max-width:560px">
    <div class="modal-baslik"><h3>İcap Bakiye Yönetimi</h3><button type="button" class="btn btn-outline btn-sm" data-kapat617>Kapat ✕</button></div>
    <div class="form-grup"><label for="bakiyeKisi617">Personel</label><select id="bakiyeKisi617">${kisiler.map(p=>`<option value="${esc(p.id)}"${String(p.id)===String(sahip)?' selected':''}>${esc(p.ad_soyad)}</option>`).join('')}</select></div>
    <div class="form-grup"><label for="bakiyeYil617">Bakiye yılı</label><input id="bakiyeYil617" type="number" min="2000" max="${bakiyeYili()}" value="${bakiyeYili()}" step="1"></div>
    <div id="bakiyeGovde617" aria-live="polite"></div>
    <div id="bakiyeForm617"></div>
  </div>`;
  document.body.appendChild(m);
  const kisi=m.querySelector('#bakiyeKisi617'),yil=m.querySelector('#bakiyeYil617'),govde=m.querySelector('#bakiyeGovde617'),form=m.querySelector('#bakiyeForm617');
  const halen=()=>m.isConnected&&bakiyeYetki617()&&mevcutPersonel.id===sahip;
  let liste=[],mesai=null,mevcutKisi=null,yukleniyor=false;
  const yenile=async()=>{
    if(!halen()||yukleniyor)return;
    const sıra=++bakiyeSira617;
    form.replaceChildren();liste=[];mesai=null;mevcutKisi=null;
    const p=kisiler.find(x=>String(x.id)===kisi.value),y=Number(yil.value);
    if(!p||!Number.isInteger(y)||y<2000||y>bakiyeYili()){govde.textContent='Geçerli personel ve yıl seçin.';return;}
    govde.textContent='Yükleniyor…';
    let r;try{r=await sb.rpc('ivts617_bakiye_liste',{p_personel:String(p.id),p_yil:y});}catch(_){r={error:true};}
    if(!halen()||sıra!==bakiyeSira617)return;
    if(r.error||!Array.isArray(r.data?.icaplar)||!Array.isArray(r.data?.izinler)){govde.textContent='Bakiye bilgisi alınamadı.';return;}
    mevcutKisi=p;liste=r.data.icaplar;
    const bakiye=bakiyeHesapla(liste,r.data.izinler,p.kadro,y);
    govde.innerHTML=`<div style="background:#e8f3f1;border:1px solid #b7ded5;border-radius:13px;padding:13px;margin:8px 0;color:#125647">
      <div style="font-size:13px;font-weight:700">Kalan Bakiye</div><div style="font-size:25px;font-weight:800">${esc(dkYaz(bakiye.kalanDk))}</div>
      <div style="font-size:12px;margin-top:5px">Toplam icap: ${esc(dkYaz(bakiye.toplamDk))} · Kullanılan izin: ${esc(dkYaz(bakiye.kullanilanDk))}</div></div>
      <div style="font-weight:800;margin:12px 0 8px">Onaylı İcap Kayıtları</div>`+
      (liste.length?liste.map((g,i)=>`<div style="border:1px solid #dce3e9;border-radius:12px;padding:12px;margin:8px 0">
       <div style="font-weight:750">${esc(bakiyeTr617(g.baslama_zamani))} → ${esc(bakiyeTr617(g.bitis_zamani))}</div>
       <div style="margin:6px 0;font-weight:700;color:#17624f">${esc(dkYaz(g.toplam_dakika))}</div>
       ${g.bagli?'<div style="font-size:12px;color:#795400;background:#fff7db;padding:8px;border-radius:8px">🔒 İzin hesabına bağlı · düzenlenemez / silinemez</div>':
          `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><button class="btn btn-outline btn-sm" type="button" data-duzenle617="${i}" style="margin:0;min-height:40px">Düzenle</button><button class="btn btn-outline btn-sm" type="button" data-sil617="${i}" style="margin:0;min-height:40px;color:#a4132c;border-color:#e4a5ac">Sil</button></div>`}</div>`).join(''):'<div class="bos">Bu yılda onaylı icap kaydı yok.</div>');
  };
  function formAc(index,tip){
    if(!halen()||yukleniyor)return;
    const g=liste[index];if(!g||g.bagli)return;
    mesai={g,tip,kisi:mevcutKisi};
    form.innerHTML=`<div style="border:1px solid #b8c9db;border-radius:12px;padding:12px;background:#f7f9fc;margin-top:14px">
      <h3 style="font-size:16px">${tip==='sil'?'İcap Kaydını Sil':'İcap Kaydını Düzenle'}</h3>
      <p style="font-size:13px;margin:8px 0">${esc(mevcutKisi.ad_soyad)} · ${esc(bakiyeTr617(g.baslama_zamani))} · ${esc(dkYaz(g.toplam_dakika))}</p>
      ${tip==='duzenle'?`<div class="form-grup"><label for="bakiyeBas617">Başlama (Türkiye saati)</label><input id="bakiyeBas617" type="datetime-local" step="1" value="${esc(bakiyeInput617(g.baslama_zamani))}"></div>
        <div class="form-grup"><label for="bakiyeBit617">Bitiş (Türkiye saati)</label><input id="bakiyeBit617" type="datetime-local" step="1" value="${esc(bakiyeInput617(g.bitis_zamani))}"></div>`:'<p style="color:#a4132c;font-size:13px">Bu kayıt silinir ve bakiyeden düşer. İzin kayıtları değiştirilmez.</p>'}
      <div class="form-grup"><label for="bakiyeNeden617">İşlem gerekçesi</label><textarea id="bakiyeNeden617" rows="2" maxlength="250" placeholder="Gerekçeyi yazın"></textarea></div>
      <button type="button" class="btn btn-primary" style="${tip==='sil'?'background:#a4132c;':''}" data-onay617>${tip==='sil'?'Kaydı Sil':'Değişikliği Kaydet'}</button>
      <button type="button" class="btn btn-link" data-iptal617>Vazgeç</button></div>`;
    form.scrollIntoView({block:'nearest',behavior:'smooth'});
  }
  async function kaydet(){
    if(!halen()||yukleniyor||!mesai)return;
    const {g,tip,kisi:p}=mesai;
    const neden=form.querySelector('#bakiyeNeden617')?.value.trim()||'';
    const bas=tip==='duzenle'?bakiyeISO617(form.querySelector('#bakiyeBas617')?.value):null;
    const bit=tip==='duzenle'?bakiyeISO617(form.querySelector('#bakiyeBit617')?.value):null;
    if(neden.length<3||neden.length>250)return toast('İşlem gerekçesini yazın (3–250 karakter).');
    if(tip==='duzenle'&&(!bas||!bit||Date.parse(bit)<=Date.parse(bas)||Date.parse(bit)>Date.now()))return toast('Başlama ve bitiş saatini kontrol edin.');
    if(!confirm(tip==='sil'?'Bu onaylı icap kaydı silinsin ve bakiye yeniden hesaplansın mı?':'İcap saatleri değiştirilsin ve bakiye yeniden hesaplansın mı?'))return;
    yukleniyor=true;kisi.disabled=true;yil.disabled=true;
    const btn=form.querySelector('[data-onay617]');if(btn)btn.disabled=true;
    try{
      const {data,error}=await sb.rpc('ivts617_bakiye_islem',{p_id:String(g.id),p_personel:String(p.id),p_islem:tip,p_eski_bas:g.baslama_zamani,p_eski_bit:g.bitis_zamani,p_eski_dk:g.toplam_dakika,p_bas:bas,p_bit:bit,p_neden:neden});
      if(!halen())return;
      if(error||data?.ok!==true){toast(error?.message||'İşlem doğrulanamadı.');return;}
      toast(data.degisti===false?'Değişiklik yok.':'İcap bakiyesi güncellendi.','basari');
      yukleniyor=false;await yenile();panelYukleGecikmeli(0);
    }catch(_){if(halen())toast('Bağlantı kesildi. İşlemi tekrarlamadan listeyi yenileyin.');}
    finally{yukleniyor=false;if(halen()){kisi.disabled=false;yil.disabled=false;if(btn)btn.disabled=false;}}
  }
  kisi.addEventListener('change',yenile);yil.addEventListener('change',yenile);
  m.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(e.target===m||b?.hasAttribute('data-kapat617')){if(!yukleniyor)bakiyeKapat617();return;}
    if(!b||!halen()||yukleniyor)return;
    if(b.hasAttribute('data-duzenle617'))formAc(Number(b.dataset.duzenle617),'duzenle');
    if(b.hasAttribute('data-sil617'))formAc(Number(b.dataset.sil617),'sil');
    if(b.hasAttribute('data-iptal617')){mesai=null;form.replaceChildren();}
    if(b.hasAttribute('data-onay617'))void kaydet();
  });
  await yenile();
}

// ---------- RAPORLAMA ----------
// Yetki: Süper Admin ve Grup Amiri tüm personelin, Vardiya Çavuşu yalnızca kendi vardiyasının (kendisi dahil) raporunu alır.
let raporPersonelleri = [];
const raporYetkili = () => ['super_admin', 'grup_amiri', 'vardiya_cavusu'].includes(mevcutPersonel?.rol);

async function raporModalAc() {
  if (document.getElementById('raporModal')) return;
  if (!raporYetkili()) return toast("Rapor alma yetkiniz yok.");
  const cavus = mevcutPersonel.rol === 'vardiya_cavusu';
  if (cavus && !mevcutPersonel.vardiya) return toast("Vardiyanız sistemde tanımlı değil. Yöneticinize başvurun.");
  let sorgu = sb.from('personel').select('id, ad_soyad, rol, kadro, vardiya').order('ad_soyad', { ascending: true });
  if (cavus) sorgu = sorgu.eq('vardiya', mevcutPersonel.vardiya);
  const { data, error } = await sorgu;
  if (error || !data) return toast("Personel listesi alınamadı.");
  raporPersonelleri = data;
  if (document.getElementById('raporModal')) return;

  const bugun = yerelTarih(new Date());
  const ayBasi = yerelTarih(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const kapsamHtml = cavus
    ? `<input type="text" value="${esc(mevcutPersonel.vardiya)}. Vardiya (kendiniz ve vardiya personeli)" disabled><input type="hidden" id="rpKapsam" value="${esc(mevcutPersonel.vardiya)}">`
    : `<select id="rpKapsam" onchange="raporPersonelListele()">
         <option value="tum">Tüm Personel</option><option value="1">1. Vardiya</option><option value="2">2. Vardiya</option><option value="3">3. Vardiya</option><option value="gunduz">Gündüz Personeli</option>
       </select>`;
  const secenek = (id, baslik, aciklama, isaretli) => `<label class="icap-sec-satir${isaretli ? ' secili' : ''}">
      <input type="checkbox" id="${id}" ${isaretli ? 'checked' : ''} onchange="raporSecimGuncelle()">
      <span class="icap-sec-bilgi"><b>${baslik}</b><br><small style="color:#64748b">${aciklama}</small></span></label>`;
  const html = `<div class="modal aktif" id="raporModal"><div class="modal-content">
    <h3 id="rpBaslik64">📊 Raporlama</h3>
    <div id="rpSecim64">
    <p class="alt-not">İstediğiniz raporları işaretleyin. Her rapor ayrı bir Excel dosyası olarak ${ivtsMobil?'hazırlanır':'indirilir'}.</p>
    <div class="form-satir">
      <div class="form-grup"><label>Başlangıç</label><input type="date" id="raporBaslangic" value="${ayBasi}"></div>
      <div class="form-grup"><label>Bitiş</label><input type="date" id="raporBitis" value="${bugun}"></div>
    </div>
    <div class="form-grup"><label>Kapsam</label>${kapsamHtml}</div>
    <div class="form-grup"><label>Personel</label><select id="rpPersonel"></select></div>
    <div class="form-grup"><label>Raporlar</label>
      <div class="icap-sec-liste" style="max-height:none">
        ${secenek('rpBakiye', 'Bakiye Raporu', 'Toplam icap, kullanılan izin ve kalan bakiye (bitiş tarihinin yılına göre)', true)}
        ${secenek('rpIcap', 'İcap Detay Raporu', 'Seçilen dönemdeki onaylı icap kayıtları (kişi bazlı)', false)}
        ${secenek('rpIzin', 'İzin Detay Raporu', 'Seçilen dönemdeki onaylı izin kayıtları (kişi bazlı)', false)}
      </div>
    </div>
    <button type="button" class="btn btn-primary" id="rpIndirBtn" onclick="raporIndir()">${ivtsMobil?'Raporları Oluştur':'⬇ Raporları İndir'}</button>
    </div>
    <div id="rpDosyalar60" aria-live="polite" style="display:none"></div>
    <button type="button" id="rpGeri64" class="btn btn-outline" style="display:none;margin-top:12px">Yeni rapor oluştur</button>
    <button type="button" class="btn btn-link" onclick="document.getElementById('raporModal').remove()">Kapat</button>
  </div></div>`;
  document.body.insertAdjacentHTML('beforeend', html);
  const modal64=document.getElementById('raporModal');
  modal64.querySelector('#rpGeri64').onclick=()=>{
    if(modal64.querySelector('#rpDosyalar60 button:disabled'))return toast('İndirme işleminin tamamlanmasını bekleyin.');
    rpGorunum64(modal64,false);
  };
  raporPersonelListele();
  raporSecimGuncelle();
  if(ivtsMobil) window.parent.postMessage({tip:'icap-rapor-kontrol60'},'https://necipkut.github.io');
}
window.raporPersonelListele = function () {
  const k = document.getElementById('rpKapsam')?.value, sel = document.getElementById('rpPersonel'); if (!sel) return;
  const liste = raporPersonelleri.filter(p => k === 'tum' || (k === 'gunduz' ? !p.vardiya : String(p.vardiya) === String(k)));
  sel.innerHTML = `<option value="">Tümü (${liste.length} kişi)</option>` + liste.map(p => `<option value="${p.id}">${esc(p.ad_soyad)}</option>`).join('');
};
window.raporSecimGuncelle = function () {
  const n = ['rpBakiye', 'rpIcap', 'rpIzin'].filter(id => document.getElementById(id)?.checked).length;
  document.querySelectorAll('#raporModal .icap-sec-satir').forEach(l => l.classList.toggle('secili', !!l.querySelector('input')?.checked));
  const b = document.getElementById('rpIndirBtn'); if (!b) return;
  b.disabled = n === 0 || b.dataset.hazirlaniyor==='1'; b.innerText = b.dataset.hazirlaniyor==='1'?'Hazırlanıyor…':n ? (ivtsMobil ? `${n} Raporu Oluştur` : `⬇ ${n} Raporu İndir`) : 'Rapor seçin';
};

function hizliAciklama(btn) {
  const ta = document.getElementById('gorevAciklama');
  if (!ta) return;
  const secili = btn.classList.contains('secili');
  document.querySelectorAll('.hizli-btn').forEach(b => { b.classList.remove('secili'); b.setAttribute('aria-pressed','false'); });
  if (secili) { ta.value = ''; return; }
  btn.classList.add('secili');
  btn.setAttribute('aria-pressed','true');
  ta.value = btn.dataset.metin; 
  if (navigator.vibrate) navigator.vibrate(15);
}

// ---------- SAYAÇ + ARKA PLAN WIDGET'I ----------
// Tarayıcı, sayfa arka plana alınınca zamanlayıcıları dondurur ve medya bildirimini yalnızca SES ÇALARKEN gösterir.
// Bu yüzden icap sürerken duyulmayacak kadar sessiz bir ses döngüsü çalınır; böylece
//  1) telefonun kilit ekranı / bildirim çubuğunda "İcap Görevi" medya kartı (canlı sayaç) görünür,
//  2) uygulama arka plana alınsa bile sayaç güncellenmeye devam eder.
// Ek olarak (izin verilirse) bildirim çubuğuna kalıcı bir "İcap devam ediyor" bildirimi bırakılır.
// Not: icap süresi sunucudaki başlama zamanından hesaplanır; widget kapansa bile görev ve süre kaybolmaz.
const widget = { audio: null, aktif: false, baslama: null, sonBildirim: 0 };

function sessizSesUret() {
  // 1 sn, 8 kHz, 8 bit mono WAV; duyulmayacak kadar küçük titreşim (tam sıfır "sessiz" sayılıp medya oturumu açılmayabilir)
  const n = 8000, buf = new Uint8Array(44 + n), dv = new DataView(buf.buffer);
  const yaz = (o, t) => { for (let i = 0; i < t.length; i++) buf[o + i] = t.charCodeAt(i); };
  yaz(0, 'RIFF'); dv.setUint32(4, 36 + n, true); yaz(8, 'WAVE'); yaz(12, 'fmt ');
  dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, 8000, true); dv.setUint32(28, 8000, true); dv.setUint16(32, 1, true); dv.setUint16(34, 8, true);
  yaz(36, 'data'); dv.setUint32(40, n, true);
  for (let i = 0; i < n; i++) buf[44 + i] = 128 + (i % 2 ? 1 : -1);
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}

function widgetSesBaslat() {
  try {
    if (!widget.audio) {
      widget.audio = new Audio(sessizSesUret());
      widget.audio.loop = true;
      widget.audio.volume = 0.05;
      widget.audio.setAttribute('playsinline', '');
    }
    if (widget.audio.paused) {
      const p = widget.audio.play();
      if (p && p.catch) p.catch(() => { widget.bekleyenDokunus = true; }); // dokunuş (kullanıcı etkileşimi) gerekebilir
    }
  } catch (e) { console.error('Widget ses hatası', e); }
}

function widgetBildirimIzni() {
  try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); } catch (e) {}
}

// Bildirim çubuğu için tek renkli (beyaz) küçük simge: Android bunu sistem rengiyle boyar
let _rozetUrl = null;
function widgetRozetUrl() {
  if (_rozetUrl !== null) return _rozetUrl;
  try {
    const c = document.createElement('canvas'); c.width = c.height = 96;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.beginPath();
    g.moveTo(48, 6); g.bezierCurveTo(52, 28, 78, 38, 78, 62); g.bezierCurveTo(78, 80, 64, 90, 48, 90);
    g.bezierCurveTo(32, 90, 18, 80, 18, 62); g.bezierCurveTo(18, 50, 26, 42, 32, 34);
    g.bezierCurveTo(34, 44, 38, 48, 42, 50); g.bezierCurveTo(40, 32, 42, 18, 48, 6); g.fill();
    _rozetUrl = c.toDataURL('image/png');
  } catch (e) { _rozetUrl = undefined; }
  return _rozetUrl;
}

async function widgetBildirimGuncelle(sureStr, zorla = false) {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    if (!zorla && Date.now() - widget.sonBildirim < 30000) return; // en fazla 30 sn'de bir
    widget.sonBildirim = Date.now();
    // Standart Android bildirimi saniyede bir yenilenmez; düşük pil/veri tüketimi için
    // 30 saniyede bir güncellenir. Gerçek zamanlı ilerleme Media Session konumundan gelir.
    const secenek = {
      body: `Geçen süre: ${sureStr}  ·  Başlama: ${saatYaz(widget.baslama)}\nSeydişehir İtfaiyesi İcap Takip`,
      tag: 'icap-aktif', renotify: false, silent: true, requireInteraction: true,
      icon: mutlakUrl(IKN_YANGIN), badge: widgetRozetUrl(), timestamp: new Date(widget.baslama).getTime()
    };
    const baslik = 'İcap Görevi Devam Ediyor';
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null;
    if (reg && reg.showNotification) await reg.showNotification(baslik, secenek);
    else new Notification(baslik, secenek);
  } catch (e) { console.error('Widget bildirim hatası', e); }
}

async function widgetBildirimKapat() {
  try {
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null;
    if (reg && reg.getNotifications) (await reg.getNotifications({ tag: 'icap-aktif' })).forEach(n => n.close());
  } catch (e) {}
}

function widgetKapat() {
  widget.aktif = false; widget.baslama = null; widget.denendi = false;
  try { if (widget.audio) widget.audio.pause(); } catch (e) {}
  if ('mediaSession' in navigator) {
    try { navigator.mediaSession.playbackState = 'none'; navigator.mediaSession.metadata = null; } catch (e) {}
  }
  document.title = 'Seydişehir İtfaiyesi - İcap Takip';
  widgetBildirimKapat();
}

function widgetGuncelle(sn, sureStr) {
  document.title = `⏱️ ${sureStr} | İcap Görevi`;
  if ('mediaSession' in navigator) {
    try {
      if (!widget.aktif || !navigator.mediaSession.metadata) {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: `İcap Görevi: ${sureStr}`, artist: mevcutPersonel?.ad_soyad || 'İtfaiye Personeli',
          album: 'Seydişehir İtfaiyesi', artwork: [{ src: mutlakUrl(IKN_YANGIN), sizes: '192x192', type: 'image/png' }]
        });
        // Kullanıcı "duraklat"a basarsa ses durur; icap süresince çalmaya devam etmesi için geri başlat
        navigator.mediaSession.setActionHandler('pause', () => widgetSesBaslat());
        navigator.mediaSession.setActionHandler('play', () => widgetSesBaslat());
        ['stop', 'seekbackward', 'seekforward', 'previoustrack', 'nexttrack'].forEach(a => { try { navigator.mediaSession.setActionHandler(a, null); } catch (e) {} });
      } else {
        navigator.mediaSession.metadata.title = `İcap Görevi: ${sureStr}`;
      }
      navigator.mediaSession.playbackState = 'playing';
      // Sabit süre kullanılır: önceki kodda duration her saniye sn ile birlikte
      // büyüdüğü için ilerleme çubuğunun yüzdesi neredeyse sabit kalıyordu.
      // Medya oturumu aktifken Android, konumu arka planda kendi saatine göre ilerletebilir.
      if (navigator.mediaSession.setPositionState) {
        const toplamSure = 7 * 24 * 60 * 60; // 7 günlük sabit gösterim aralığı
        navigator.mediaSession.setPositionState({
          duration: toplamSure,
          position: Math.min(Math.max(0, sn), toplamSure - 1),
          playbackRate: 1
        });
      }
    } catch (e) { console.error('mediaSession hatası', e); }
  }
  widget.aktif = true;
  if (!widget.denendi) { widget.denendi = true; widgetSesBaslat(); } // sayfa yenilendiyse otomatik çalmayı dener, olmazsa ilk dokunuşta başlar
  widgetBildirimGuncelle(sureStr);
}

function sayacGuncelle() {
  const p = n => String(n).padStart(2, '0');
  const bicim = sn => `${p(Math.floor(sn / 3600))}:${p(Math.floor((sn % 3600) / 60))}:${p(sn % 60)}`;
  let kendiSn = null;

  document.querySelectorAll('[data-baslama]').forEach(el => {
    const sn = Math.max(0, Math.floor((Date.now() - new Date(el.dataset.baslama).getTime()) / 1000));
    el.innerText = bicim(sn);
    if (el.classList.contains('zaman')) { kendiSn = sn; widget.baslama = el.dataset.baslama; } // yalnızca KENDİ icap sayacı widget'a yansır
  });

  if (kendiSn !== null) widgetGuncelle(kendiSn, bicim(kendiSn));
  else if (widget.aktif) widgetKapat();
}
setInterval(sayacGuncelle, 1000);
// Sayfa yenilenince tarayıcı sesi kendiliğinden başlatmaz: ilk dokunuşta widget'ı canlandır
document.addEventListener('pointerdown', () => { if (widget.aktif && (!widget.audio || widget.audio.paused)) widgetSesBaslat(); if (widget.aktif) widgetBildirimIzni(); }, { passive: true });
// Uygulamaya dönüldüğünde sayaç anında düzelsin
document.addEventListener('visibilitychange', () => { if (!document.hidden) sayacGuncelle(); });

// ---------- İŞLEMLER ----------
function icapBaslat() {
  // Ses ve bildirim izni kullanıcı dokunuşu sırasında istenmelidir: butona basılır basılmaz başlat
  widgetSesBaslat(); widgetBildirimIzni();
  return tekSefer('icapBaslat', async () => {
    const aciklama = (document.getElementById('gorevAciklama')?.value || '').trim();
    // Çift dokunma / iki cihazdan aynı anda başlatma: zaten aktif icabınız varsa yenisi açılmaz
    const { data: acik } = await sb.from('icap_gorevleri').select('id').eq('personel_id', mevcutPersonel.id).eq('durum', 'aktif').limit(1);
    if (acik && acik.length) { toast("Zaten devam eden bir icap göreviniz var."); return panelYukle(); }
    // baslama_zamani gönderilmez: veritabanı kendi saatini (now()) yazar, telefon saati yanlış olsa da süre doğru olur
    const { error } = await sb.from('icap_gorevleri').insert([{ personel_id: mevcutPersonel.id, vardiya: mevcutPersonel.vardiya, gorev_aciklamasi: aciklama, durum: 'aktif' }]);
    if (error) { widgetKapat(); toast("Hata: " + error.message); }
    else { toast("İcap başlatıldı", "basari"); widget.sonBildirim = 0; await logEkle("İcap Başlattı", aciklama); await panelYukle(); window.scrollTo(0, 0); }
  });
}

function istasyondayim(id) { return tekSefer('istasyon' + id, () => istasyondayimIc(id)); }
async function istasyondayimIc(id) {
  const { error } = await sb.from('icap_gorevleri').update({ istasyona_varis_zamani: new Date().toISOString() }).eq('id', id).eq('durum', 'aktif');
  if (error) {
    if (['42703', 'PGRST204'].includes(error.code) || /istasyona_varis/.test(error.message || '')) return toast("Veritabanı güncellemesi gerekli (SQL dosyası çalıştırılmalı).");
    return toast("Hata: " + error.message);
  }
  toast("İstasyona varışınız kaydedildi. Aktif icap görevlisiniz.", "basari");
  await logEkle("İstasyona Vardı");
  panelYukle();
}

function icapBitir(id, manuelBitis = null) {
  if (!manuelBitis && !confirm("İcap görevini bitirmek istiyor musunuz?")) return;
  return tekSefer('bitir' + id, () => icapBitirIc(id, manuelBitis));
}
async function icapBitirIc(id, manuelBitis) {
  const bitisAn = manuelBitis || new Date();
  const { data, error: okuHata } = await sb.from('icap_gorevleri').select('baslama_zamani, durum').eq('id', id).single();
  if (okuHata || !data) return toast("İcap kaydı okunamadı. Bağlantınızı kontrol edin.");
  if (data.durum !== 'aktif') { toast("Bu icap zaten bitirilmiş."); return panelYukle(); }
  const dk = Math.floor((bitisAn - new Date(data.baslama_zamani)) / 60000);
  if (dk <= 0) return toast("Bitiş zamanı başlama zamanından sonra olmalı.");
  // Bitirmeyi unutma ihtimaline karşı uzun süreli icaplarda ek onay
  if (dk > 24 * 60 && !confirm(`Bu icap ${dkYaz(dk)} sürmüş görünüyor.\n\nBitirmeyi unuttuysanız "İptal"e basıp "Bitiş Saatini Manuel Gir" bölümünden gerçek bitiş saatini seçin.\n\nBu süreyle bitirilsin mi?`)) return;
  // Er/Şoför icabını vardiya çavuşu, Vardiya Çavuşu icabını Grup Amiri onaylar; yalnız Grup Amiri kendi icabını otomatik onaylar
  const otomatikOnay = mevcutPersonel.rol === 'grup_amiri';
  const guncelle = { bitis_zamani: bitisAn.toISOString(), toplam_dakika: dk, durum: otomatikOnay ? 'onaylandi' : 'onay_bekliyor', onaylayan_id: otomatikOnay ? mevcutPersonel.id : null, onay_zamani: otomatikOnay ? new Date().toISOString() : null };
  
  let { error } = await sb.from('icap_gorevleri').update(guncelle).eq('id', id).eq('durum', 'aktif');
  if (error) toast("Hata: " + error.message);
  else { 
    toast("İcap bitirildi", "basari"); 
    await logEkle(manuelBitis ? "İcabı Manuel Bitirdi" : "İcabı Bitirdi", `Süre: ${dk} dk${manuelBitis ? ' · Bitiş: ' + manuelBitis.toLocaleString('tr-TR') : ''}`); 
    widgetKapat();
    panelYukle(); 
  }
}

function onayla(id, tip) { return tekSefer('onay' + id, () => onaylaIc(id, tip)); }
async function onaylaIc(id, tip) {
  if (tip === 'izin' && mevcutPersonel?.rol !== 'grup_amiri') return toast('İcap izinlerini yalnız Grup Amiri onaylayabilir veya reddedebilir.');
  const tablo = tip === 'icap' ? 'icap_gorevleri' : 'icap_izin_talepleri';
  const guncelle = { durum: 'onaylandi', onaylayan_id: mevcutPersonel.id, onay_zamani: new Date().toISOString() };
  
  // Yalnızca hâlâ bekleyen kayıt güncellenir: iki amir aynı anda basarsa çift işlem olmaz
  let { data: guncellenen, error } = await sb.from(tablo).update(guncelle).eq('id', id).eq('durum', 'onay_bekliyor').select('id');
  if (error) return toast("Onaylanamadı: " + error.message);
  if (Array.isArray(guncellenen) && guncellenen.length === 0) { toast("Bu kayıt başka bir yetkili tarafından zaten işlenmiş."); return panelYukle(); }
  
  toast("Onaylandı", "basari");
  await logEkle(tip === 'icap' ? "İcap Onayladı" : "İzin Onayladı");
  panelYukle();
}

function reddet(id, tip) {
  if (tip === 'izin' && mevcutPersonel?.rol !== 'grup_amiri') return toast('İcap izinlerini yalnız Grup Amiri onaylayabilir veya reddedebilir.');
  const sebep = prompt("Red sebebi (personel bu açıklamayı görür):");
  if (sebep === null) return;
  if (!sebep.trim()) return toast("Lütfen red sebebini yazın.");
  return tekSefer('red' + id, () => reddetIc(id, tip, sebep.trim()));
}
async function reddetIc(id, tip, sebep) {
  if (tip === 'izin' && mevcutPersonel?.rol !== 'grup_amiri') return toast('İcap izinlerini yalnız Grup Amiri onaylayabilir veya reddedebilir.');
  const tablo = tip === 'icap' ? 'icap_gorevleri' : 'icap_izin_talepleri';
  const { data: guncellenen, error } = await sb.from(tablo).update({ durum: 'reddedildi', onaylayan_id: mevcutPersonel.id, red_sebebi: sebep }).eq('id', id).eq('durum', 'onay_bekliyor').select('id');
  if (error) return toast("Reddedilemedi: " + error.message);
  if (Array.isArray(guncellenen) && guncellenen.length === 0) { toast("Bu kayıt başka bir yetkili tarafından zaten işlenmiş."); return panelYukle(); }

  toast("Reddedildi");
  await logEkle(tip === 'icap' ? "İcap Reddetti" : "İzin Reddetti", sebep);
  panelYukle();
}

// ---------- MODALLAR ----------

// ============================================================
// MANUEL İCAP GİRİŞİ (başlatmayı / bitirmeyi unutanlar için)
// Saat girişi telefonun saat seçicisiyle (alarm kurar gibi) yapılır; elle yazılan hatalı format olmaz.
// Gün seçimi yalnızca bugün ve son MANUEL_GERI_GUN gün ile sınırlıdır.
// ============================================================
const MANUEL_GERI_GUN = 3;                // en fazla kaç gün öncesine manuel giriş yapılabilir (bugün dahil değil)

function yerelTarih(d) {
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function gunSecenekleriHtml(geriGun) {
  const adlar = ['Bugün', 'Dün', '2 gün önce', '3 gün önce', '4 gün önce'];
  let o = '';
  for (let i = 0; i <= geriGun; i++) {
    const d = new Date(); d.setDate(d.getDate() - i);
    o += `<option value="${yerelTarih(d)}">${adlar[i] || i + ' gün önce'} · ${d.toLocaleDateString('tr-TR')}</option>`;
  }
  return o;
}
function tarihInputHtml(id, onchange) {
  const bugun = new Date(), min = new Date(); min.setDate(min.getDate() - MANUEL_GERI_GUN);
  return `<input type="date" id="${id}" value="${yerelTarih(bugun)}" min="${yerelTarih(min)}" max="${yerelTarih(bugun)}" onchange="${onchange}">`;
}
function tarihSaatOku(gunId, saatId) {
  const g = document.getElementById(gunId)?.value, s = document.getElementById(saatId)?.value;
  if (!g || !s || !/^\d{2}:\d{2}$/.test(s)) return null;
  const d = new Date(`${g}T${s}:00`);
  return isNaN(d) ? null : d;
}

// Panel yeniden çizilirken (canlı güncelleme) yarım kalan form bozulmasın
const FORM_ALANLARI = ['mbGun', 'mbSaat', 'gorevAciklama'];
const FORM_DETAYLARI = ['mbDetay'];
function formDurumKaydet() {
  const o = { alan: {}, acik: {}, secim621: document.querySelector('#icapYeni621 .hizli-btn.secili')?.dataset.metin };
  FORM_ALANLARI.forEach(id => { const e = document.getElementById(id); if (e) o.alan[id] = e.value; });
  FORM_DETAYLARI.forEach(id => { const e = document.getElementById(id); if (e) o.acik[id] = e.open; });
  return o;
}
function formDurumYukle(o) {
  if (!o) return;
  FORM_ALANLARI.forEach(id => { const e = document.getElementById(id); if (e && o.alan[id] !== undefined) e.value = o.alan[id]; });
  FORM_DETAYLARI.forEach(id => { const e = document.getElementById(id); if (e && o.acik[id]) e.open = true; });
  if (o.secim621) document.querySelectorAll('#icapYeni621 .hizli-btn:enabled').forEach(b => {
    if (b.dataset.metin === o.secim621) { b.classList.add('secili'); b.setAttribute('aria-pressed','true'); }
  });
  if (document.getElementById('mnOzet')) manuelOzetGuncelle();
}

function manuelOzetGuncelle() {
  const b = tarihSaatOku('mnGunB', 'mnSaatB'), s = tarihSaatOku('mnGunS', 'mnSaatS');
  const el = document.getElementById('mnOzet');
  if (!el) return;
  if (!b || !s) { el.className = 'manuel-ozet'; el.innerText = 'Başlama ve bitiş saatini seçin.'; return; }
  const dk = Math.round((s - b) / 60000);
  if (dk <= 0) { el.className = 'manuel-ozet hata'; el.innerText = 'Bitiş, başlamadan sonra olmalı.'; return; }
  if (s > new Date()) { el.className = 'manuel-ozet hata'; el.innerText = 'Bitiş zamanı gelecekte olamaz.'; return; }
  el.className = 'manuel-ozet tamam';
  el.innerText = `Toplam süre: ${dkYaz(dk)}`;
}

function icapManuelKaydet() { return tekSefer('manuelKaydet', icapManuelKaydetIc); }
async function icapManuelKaydetIc() {
  const m = document.getElementById('manuel627'), sahip = mevcutPersonel?.id, kimlik = mevcutPersonel?.auth_user_id;
  const ayni = () => mevcutPersonel?.id === sahip && mevcutPersonel?.auth_user_id === kimlik && mevcutPersonel?.aktif === true;
  const halen = () => m?.isConnected && m.dataset.sahip === String(sahip) && manuelKullanabilir627 && ayni();
  if (!halen()) return toast("Geçmiş icap kaydı şu an kullanılamıyor.");
  const aciklama = [document.getElementById('mnTur627')?.value || '', (document.getElementById('mnAciklama627')?.value || '').trim()].filter(Boolean).join(' — ');
  const b = tarihSaatOku('mnGunB', 'mnSaatB'), s = tarihSaatOku('mnGunS', 'mnSaatS');
  if (!b || !s) return toast("Başlama ve bitiş saatini seçin.");
  const dk = Math.round((s - b) / 60000);
  if (dk <= 0) return toast("Bitiş zamanı başlamadan sonra olmalı.");
  if (s > new Date()) return toast("Bitiş zamanı gelecekte olamaz.");

  // Kendi diğer icap kayıtlarıyla çakışma kontrolü
  const arama = new Date(b.getTime() - 48 * 3600 * 1000).toISOString();
  const { data: mevcut, error: kontrolHata } = await sb.from('icap_gorevleri').select('baslama_zamani, bitis_zamani, durum').eq('personel_id', mevcutPersonel.id).in('durum', ['aktif', 'onay_bekliyor', 'onaylandi']).gte('baslama_zamani', arama);
  if (!halen()) return;
  if (kontrolHata) return toast("Kayıt çakışma kontrolü yapılamadı. Tekrar deneyin.");
  const cakisan = (mevcut || []).find(k => {
    const k1 = new Date(k.baslama_zamani), k2 = k.bitis_zamani ? new Date(k.bitis_zamani) : new Date(8640000000000000);
    return b < k2 && s > k1;
  });
  if (cakisan) return toast("Bu saat aralığı mevcut bir icap kaydınızla çakışıyor.");

  const bas = `${tarihYaz(b)} ${saatYaz(b)}`, bit = `${tarihYaz(s)} ${saatYaz(s)}`;
  if (!confirm(`Geçmiş icap kaydedilsin mi?\n\nBaşlama: ${bas}\nBitiş: ${bit}\nSüre: ${dkYaz(dk)}`)) return;

  // Er/Şoför icabını vardiya çavuşu, Vardiya Çavuşu icabını Grup Amiri onaylar; yalnız Grup Amiri kendi icabını otomatik onaylar
  if (!halen()) return;
  const otomatikOnay = mevcutPersonel.rol === 'grup_amiri';
  const { error } = await sb.from('icap_gorevleri').insert([{
    personel_id: mevcutPersonel.id,
    vardiya: mevcutPersonel.vardiya,
    gorev_aciklamasi: '[MANUEL] ' + aciklama,
    baslama_zamani: b.toISOString(),
    bitis_zamani: s.toISOString(),
    toplam_dakika: dk,
    durum: otomatikOnay ? 'onaylandi' : 'onay_bekliyor',
    onaylayan_id: otomatikOnay ? mevcutPersonel.id : null,
    onay_zamani: otomatikOnay ? new Date().toISOString() : null
  }]);
  if (!ayni()) return;
  if (error) return toast("Manuel icap kaydedilemedi: " + error.message);
  m.remove();

  toast(otomatikOnay ? "Manuel icap kaydedildi." : "Manuel icap onaya gönderildi.", "basari");
  await logEkle("Manuel İcap Girdi", `${bas} → ${bit} (${dkYaz(dk)})`);
  if (ayni()) panelYukle();
}

async function manuelBitisOzet(id) {
  const el = document.getElementById('mbOzet'); if (!el) return;
  const s = tarihSaatOku('mbGun', 'mbSaat');
  if (!s) { el.className = 'manuel-ozet'; el.innerText = 'Bitiş saatini seçin.'; return; }
  const { data } = await sb.from('icap_gorevleri').select('baslama_zamani').eq('id', id).single();
  const dk = Math.round((s - new Date(data.baslama_zamani)) / 60000);
  if (dk <= 0) { el.className = 'manuel-ozet hata'; el.innerText = 'Bitiş, başlamadan sonra olmalı.'; return; }
  if (s > new Date()) { el.className = 'manuel-ozet hata'; el.innerText = 'Bitiş zamanı gelecekte olamaz.'; return; }
  el.className = 'manuel-ozet tamam'; el.innerText = `Toplam süre: ${dkYaz(dk)}`;
}

async function icapBitirManuel(id) {
  const s = tarihSaatOku('mbGun', 'mbSaat');
  if (!s) return toast("Bitiş saatini seçin.");
  if (s > new Date()) return toast("Bitiş zamanı gelecekte olamaz.");
  const { data } = await sb.from('icap_gorevleri').select('baslama_zamani').eq('id', id).single();
  const dk = Math.round((s - new Date(data.baslama_zamani)) / 60000);
  if (dk <= 0) return toast("Bitiş zamanı başlamadan sonra olmalı.");
  if (!confirm(`İcap şu zamanda bitirilsin mi?\n\nBitiş: ${tarihYaz(s)} ${saatYaz(s)}\nSüre: ${dkYaz(dk)}`)) return;
  await icapBitir(id, s);
}

// ============================================================
// MEMUR FAZLA ÇALIŞMA MESAİ CETVELİ (Excel)
// Onaylı memur izin talebini karşılayan icap kayıtları (eskiden yeniye, FIFO) şablona otomatik doldurulur.
// ============================================================
const CETVEL_BIRIM = 'İTFAİYE DAİRE BAŞKANLIĞI';
const CETVEL_NEDEN = 'VARDİYA TATİLİNDE  ÇALIŞMA';
const CETVEL_SAYFA_SATIR = 8;

function cetvelSureYaz(dk) {
  const s = Math.floor(dk / 60), m = dk % 60;
  if (s && m) return `${s} SAAT ${m} DAKİKA`;
  return s ? `${s} SAAT` : `${m} DAKİKA`;
}

function exceljsYukle() {
  if (window.ExcelJS) return Promise.resolve();
  return new Promise((res, rej) => {
    const sc = document.createElement('script');
    sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js';
    sc.onload = res; sc.onerror = () => rej(new Error('Excel kütüphanesi yüklenemedi (internet bağlantısını kontrol edin).'));
    document.head.appendChild(sc);
  });
}

// Seçilen izin talebini karşılayan icap parçalarını bulur.
// Talepte personelin seçtiği icaplar (secilen_icaplar) varsa onlar; eski taleplerde (seçimsiz) en eski icaptan başlayarak otomatik karşılanır.
// Aynı icabı birden çok izin kullanırsa, parçalar icabın başından itibaren sırayla (izin sırasına göre) dizilir.
async function cetvelParcalari(personelId, izinId) {
  const [{ data: icaps }, { data: izins }] = await Promise.all([
    sb.from('icap_gorevleri').select('*').eq('personel_id', personelId).eq('durum', 'onaylandi').order('baslama_zamani', { ascending: true }),
    sb.from('icap_izin_talepleri').select('*').eq('personel_id', personelId).eq('durum', 'onaylandi').order('izin_tarihi', { ascending: true }).order('onay_zamani', { ascending: true })
  ]);
  const hedefIzin = (izins || []).find(x => x.id === izinId);
  const yil = hedefIzin ? yilOf(hedefIzin.izin_tarihi) : bakiyeYili();   // bakiye yıllık: yalnız aynı yılın icapları karşılar
  const liste = (icaps || []).filter(k => yilOf(k.baslama_zamani) === yil && (k.toplam_dakika || 0) > 0);
  const harita = {}, imlec = {}, kalan = {};
  liste.forEach(k => { harita[k.id] = k; imlec[k.id] = 0; kalan[k.id] = k.toplam_dakika; });
  const parcaAl = (k, dk, hedefe) => {
    const al = Math.min(dk, kalan[k.id]); if (al <= 0) return 0;
    if (hedefe) hedefe.push({ baslangic: new Date(new Date(k.baslama_zamani).getTime() + imlec[k.id] * 60000), dk: al, icapId: k.id });
    imlec[k.id] += al; kalan[k.id] -= al; return al;
  };
  for (const iz of (izins || []).filter(x => yilOf(x.izin_tarihi) === yil)) {
    const secili = []; let ihtiyac = iz.talep_edilen_dakika || 0;
    const hedef = iz.id === izinId ? secili : null;
    if (Array.isArray(iz.secilen_icaplar) && iz.secilen_icaplar.length) {
      for (const s of iz.secilen_icaplar) { const k = harita[s.icap_id]; if (k) ihtiyac -= parcaAl(k, s.dk, hedef); }
    } else {
      for (const k of liste) { if (ihtiyac <= 0) break; ihtiyac -= parcaAl(k, ihtiyac, hedef); }
    }
    if (iz.id === izinId) return { parcalar: secili, eksik: Math.max(0, ihtiyac), izin: iz };
  }
  return null;
}

function cetvelSayfaYaz(wb, ad, satirlar, baslaNo, tanzim, kisi) {
  const ws = wb.addWorksheet(ad, { pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 1, margins: { left: 0.7, right: 0.7, top: 0.75, bottom: 0.75, header: 0.3, footer: 0.3 } } });
  const gen = [6.14, 8.29, 12.57, 22, 23.14, 16.29, 18.57, 13.29, 17.71, 19.71];
  gen.forEach((w, i) => ws.getColumn(i + 1).width = w);
  const T = 'Times New Roman', C = 'Calibri';
  const med = { style: 'medium' }, thin = { style: 'thin' };
  const tamKenar = (st) => ({ left: st, right: st, top: st, bottom: st });

  ws.mergeCells('A1:I1');
  const a1 = ws.getCell('A1'); a1.value = 'FAZLA ÇALIŞMA MESAİ CETVELİ';
  a1.font = { name: T, size: 12, bold: true }; a1.alignment = { horizontal: 'center', vertical: 'middle' }; a1.border = tamKenar(med);
  const j1 = ws.getCell('J1'); j1.value = 'TANZİM TARİH ' + tanzim;
  j1.font = { name: T, size: 12, bold: true }; j1.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; j1.border = tamKenar(med);
  ws.getRow(1).height = 31.95;

  ['SIRA NO', 'SİCİL NO', 'TARİH', 'AD SOYAD', 'BİRİMİ', 'MESAİ NEDENİ', 'BAŞLAMA SAATİ', 'BİTİŞ SAATİ', 'TOPLAM (SAAT)', 'İMZA'].forEach((t, i) => {
    const c = ws.getCell(2, i + 1); c.value = t;
    c.font = { name: T, size: 12 }; c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; c.border = tamKenar(med);
  });
  ws.getRow(2).height = 36;

  for (let i = 0; i < CETVEL_SAYFA_SATIR; i++) {
    const r = 3 + i, s = satirlar[i];
    ws.getRow(r).height = 43.2;
    const deger = [baslaNo + i, s ? kisi.sicil : null, s ? s.tarih : null, s ? kisi.ad : null, CETVEL_BIRIM, CETVEL_NEDEN, s ? s.bas : null, s ? s.bit : null, s ? s.toplam : null, null];
    deger.forEach((v, k) => {
      const c = ws.getCell(r, k + 1); c.value = v;
      c.font = { name: C, size: k === 0 ? 12 : 11, bold: k === 0 };
      c.alignment = { horizontal: k === 4 ? undefined : 'center', vertical: 'middle', wrapText: k === 5 };
      c.border = { left: k === 0 ? med : thin, right: k === 9 ? med : thin, top: thin, bottom: i === CETVEL_SAYFA_SATIR - 1 ? med : thin };
      if (k === 6 || k === 7) c.numFmt = 'h:mm';
    });
  }

  [['C', 'D', 'KOORDİNASYON AMİRİ'], ['F', 'G', 'ŞUBE MÜDÜRÜ'], ['I', 'J', 'İTFAİYE DAİRESİ BAŞKANI']].forEach(([k1, k2, unvan]) => {
    [[13, unvan], [14, 'Kaşe '], [15, 'İmza']].forEach(([r, t]) => {
      ws.mergeCells(`${k1}${r}:${k2}${r}`);
      const c = ws.getCell(`${k1}${r}`); c.value = t; c.font = { name: C, size: 11 }; c.alignment = { horizontal: 'center' };
    });
  });
  ws.pageSetup.printArea = 'A1:J17';
  return ws;
}

// Her satır TEK takvim gününde olmalı: gece yarısını geçen veya 24 saatlik parçalar günlere bölünür
// (örn. 12.11 20:50 → 13.11 20:50 = 12.11 20:50–24:00 ve 13.11 00:00–20:50). Gün sonu "24:00" yazılır.
function cetvelSatirlaraBol(parcalar) {
  const satirlar = [];
  const dkOf = d => (d.getHours() * 60 + d.getMinutes()) / 1440;
  const trTarih = d => d.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  [...parcalar].sort((x, y) => x.baslangic - y.baslangic).forEach(p => {   // çizelge tarih sırasına göre
    let cur = new Date(p.baslangic), kalan = Math.round(p.dk);
    while (kalan > 0) {
      const gunSonu = new Date(cur.getFullYear(), cur.getMonth(), cur.getDate() + 1);
      const buGun = Math.min(kalan, Math.round((gunSonu - cur) / 60000));
      const bitis = new Date(cur.getTime() + buGun * 60000);
      satirlar.push({ tarih: trTarih(cur), bas: dkOf(cur), bit: bitis.getTime() >= gunSonu.getTime() ? '24:00' : dkOf(bitis), toplam: cetvelSureYaz(buGun) });
      cur = bitis; kalan -= buGun;
    }
  });
  return satirlar;
}

async function izinCizelgeIndir(izinId) {
  try {
    toast("Çizelge hazırlanıyor...", "basari");
    await exceljsYukle();
    const { data: iz, error } = await sb.from('icap_izin_talepleri').select('*, personel:personel_id(ad_soyad, sicil_no, kadro)').eq('id', izinId).single();
    if (error || !iz) return toast("İzin kaydı okunamadı.");
    if (iz.durum !== 'onaylandi') return toast("Çizelge yalnızca onaylanmış izinler için alınabilir.");
    if (iz.personel.kadro !== 'memur') return toast("Bu çizelge yalnızca memur personel içindir.");

    const sonuc = await cetvelParcalari(iz.personel_id, izinId);
    if (!sonuc || sonuc.parcalar.length === 0) return toast("Bu izni karşılayan icap kaydı bulunamadı.");

    const satirlar = cetvelSatirlaraBol(sonuc.parcalar);
    const kisi = { ad: (iz.personel.ad_soyad || '').toLocaleUpperCase('tr-TR'), sicil: iz.personel.sicil_no ? (isNaN(iz.personel.sicil_no) ? iz.personel.sicil_no : Number(iz.personel.sicil_no)) : null };
    const tanzim = new Date().toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\./g, '/');

    const wb = new ExcelJS.Workbook();
    const sayfaSayisi = Math.ceil(satirlar.length / CETVEL_SAYFA_SATIR);
    for (let s = 0; s < sayfaSayisi; s++) {
      cetvelSayfaYaz(wb, `Sayfa${s + 1}`, satirlar.slice(s * CETVEL_SAYFA_SATIR, (s + 1) * CETVEL_SAYFA_SATIR), s * CETVEL_SAYFA_SATIR + 1, tanzim, kisi);
    }
    const buf = await wb.xlsx.writeBuffer();
    const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const dosyaAd = `FAZLA_MESAI_CETVELI_${kisi.ad.replace(/[^A-Z0-9ÇĞİÖŞÜ]+/g, '_')}_${iz.izin_tarihi}.xlsx`;
    const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = dosyaAd; link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);

    if (!iz.personel.sicil_no) toast("Çizelge indirildi. Sicil no tanımlı değil: yönetici panelinden girilmeli.", "basari");
    else if (sonuc.eksik > 0) toast(`İndirildi. Uyarı: izin ${dkYaz(sonuc.eksik)} fazla (icap karşılığı yok).`, "basari");
    else toast("Fazla mesai çizelgesi indirildi.", "basari");
    await logEkle("Mesai Çizelgesi İndirdi", `${iz.personel.ad_soyad} · ${iz.izin_tarihi}`);
  } catch (e) { toast("Çizelge oluşturulamadı: " + e.message); }
}

// Yöneticiler için: onaylı memur izinlerinin listesi
async function cizelgeListeAc() {
  if (document.getElementById('cizelgeModal')) return;
  const { data } = await sb.from('icap_izin_talepleri').select('*, personel:personel_id(ad_soyad, kadro)').eq('durum', 'onaylandi').order('izin_tarihi', { ascending: false }).limit(150);
  const liste = (data || []).filter(x => x.personel?.kadro === 'memur');
  const satirlar = liste.length ? liste.map(x => `<div class="onay-item" style="border-left-color:var(--blue)">
      <div class="onay-ust"><div><div class="hucre-isim">${esc(x.personel.ad_soyad)}</div><div class="hucre-alt">İzin tarihi: ${esc(tarihYaz(x.izin_tarihi + 'T00:00:00'))} · ${dkYaz(x.talep_edilen_dakika)}</div></div></div>
      <div class="onay-btnler"><button type="button" class="btn btn-success" onclick="izinCizelgeIndir('${x.id}')">📄 Excel Çizelge İndir</button></div></div>`).join('')
    : '<div class="bos">Onaylanmış memur izni yok.</div>';
  document.body.insertAdjacentHTML('beforeend', `<div class="modal aktif" id="cizelgeModal"><div class="modal-content">
    <h3>📄 Memur Fazla Mesai Çizelgeleri</h3>${satirlar}
    <button type="button" class="btn btn-link" onclick="document.getElementById('cizelgeModal').remove()">Kapat</button></div></div>`);
}

function izinModalAc() {
  if (document.getElementById('izinModal')) return;
  return tekSefer('izinModal', izinModalAcIc);
}
async function izinModalAcIc() {
  const kid = mevcutPersonel.id;
  const [{ data: icaps }, { data: izins }, { data: bekleyen }] = await Promise.all([
    sb.from('icap_gorevleri').select('*').eq('personel_id', kid).eq('durum', 'onaylandi'),
    sb.from('icap_izin_talepleri').select('*').eq('personel_id', kid).eq('durum', 'onaylandi'),
    sb.from('icap_izin_talepleri').select('*').eq('personel_id', kid).eq('durum', 'onay_bekliyor')
  ]);
  const bakiye = bakiyeHesapla(icaps, izins, mevcutPersonel.kadro);
  const bekleyenDk = (bekleyen || []).filter(x => yilOf(x.izin_tarihi) === bakiyeYili()).reduce((s, x) => s + (x.talep_edilen_dakika || 0), 0);
  // Onay bekleyen talepler de düşülür: aynı hakla iki kez izin istenemesin
  anlikKalanBakiye = bakiye.kalanDk - bekleyenDk;
  const isci = izinGunluk(mevcutPersonel.kadro);
  const bekleyenNot = bekleyenDk > 0 ? `<div class="hucre-alt" style="margin-top:4px">Onay bekleyen talepleriniz: ${isci ? gunYaz(bekleyenDk / IZIN_GUN_DK) : dkYaz(bekleyenDk)} (düşüldü)</div>` : '';

  const giris = isci
    ? `<div class="form-grup">
         <label>Kaç gün izin kullanacaksınız?</label>
         <input type="number" id="izinGun" min="1" step="1" value="1" inputmode="numeric" oninput="izinHesapGuncelle()">
         <div class="hucre-alt" style="margin-top:4px">1 gün = 24 saat. İzin yalnızca 24 saatlik periyotlar halinde (1 gün = 24 saat, 2 gün = 48 saat…) talep edilebilir. Talep için en az 24 saatlik icap bakiyesi gerekir.${pazarKurali(mevcutPersonel.kadro) ? ' İşçi personelde izin günleri içinde Pazar günü bulunamaz.' : ''}</div>
       </div>`
    : `<div class="form-grup">
         <label>Talep Etmek İstediğiniz İzin (Saat)</label>
         <input type="number" id="izinSaat" min="1" step="0.5" value="24" inputmode="decimal" oninput="izinHesapGuncelle()">
       </div>`;

  const izinIcapKalanlar = icapKalanHesapla(icaps, [...(izins || []), ...(bekleyen || [])]);
  izinIcapSecim = { liste: izinIcapKalanlar, secili: [] };
  const izinIcapSecimHtml = `<div class="form-grup"><label>İzne Sayılacak İcaplar</label>
      <div class="hucre-alt" style="margin:-2px 0 8px">Yaptığınız icaplardan seçerek izin süresini (24 saat) tamamlayın. Seçilen icaplar çizelgeye satır satır yazılır; son icaptan gereken kısım alınır, kalanı bakiyenizde kalır.</div>
      <div id="izinSecimDurum" class="icap-sec-durum"></div>
      <div class="icap-sec-liste" id="izinIcapListe">${izinIcapListeHtml()}</div>
      ${izinIcapKalanlar.length ? '<button type="button" class="btn btn-link" style="padding:6px 0" onclick="izinIcapOtomatikSec()">⚡ En eski icaplardan otomatik seç</button>' : ''}
    </div>`;
  const html = `<div class="modal aktif" id="izinModal"><div class="modal-content">
    <h3 style="color:var(--violet)">📅 İcap İzni Talebi</h3>
    <div style="margin-bottom:12px">${bakiyeDokumHtml(bakiye, mevcutPersonel.kadro, true)}${bekleyenNot}</div>
    ${giris}
    <div class="dokum" style="margin-bottom:16px;">
       <div class="dokum-satir ilave"><span>Bu talep:</span><b id="hesaplananIzin"></b></div>
       <div class="dokum-satir toplam" style="border-bottom:none;"><span>İşlem sonrası kalan:</span><b id="kalanIzin"></b></div>
    </div>
    ${izinIcapSecimHtml}
    <div class="uyari" style="margin-bottom:12px; background:#e8f0fa; color:var(--blue); border-color:#cfe0f3;">
      ℹ️ <span>Talebiniz yetkili amire onay için iletilecektir.</span>
    </div>
    <div class="form-grup"><label>Tarih</label><input type="date" id="izinTarih" value="${yerelTarih(new Date())}" min="${bakiyeYili()}-01-01" max="${bakiyeYili()}-12-31" onchange="izinHesapGuncelle()"></div>
    <div class="izin-cakisma" id="izinPazar" style="display:none;background:#fde7ea;color:#9a0c23;border-color:#f4c7cc"></div>
    <div class="izin-cakisma" id="izinCakisma" style="display:none"></div>
    <div class="form-grup"><label>Açıklama</label><input type="text" id="izinAciklama" placeholder="İzin Açıklaması?"></div>
    <button type="button" class="btn btn-mor" onclick="izinTalepEt()">✓ Talebi Gönder</button>
    <button type="button" class="btn btn-link" onclick="document.getElementById('izinModal').remove()">İptal</button>
  </div></div>`;
  if (document.getElementById('izinModal')) return;
  document.body.insertAdjacentHTML('beforeend', html);
  izinHesapGuncelle();
}

// ---------- İZİN İÇİN İCAP SEÇİMİ ----------
let izinIcapSecim = { liste: [], secili: [] };

// Her icabın izinlerde kullanılmış kısmını düşerek kalan dakikaları verir (eski seçimsiz izinler en eski icaptan karşılanmış sayılır)
function icapKalanHesapla(icaplar, izinler, yil = bakiyeYili()) {
  const liste = (icaplar || []).filter(k => yilOf(k.baslama_zamani) === yil && (k.toplam_dakika || 0) > 0)
    .sort((x, y) => new Date(x.baslama_zamani) - new Date(y.baslama_zamani));
  const kalan = {}; liste.forEach(k => kalan[k.id] = k.toplam_dakika);
  const izl = (izinler || []).filter(x => yilOf(x.izin_tarihi) === yil).sort((x, y) => String(x.izin_tarihi).localeCompare(String(y.izin_tarihi)));
  izl.filter(x => Array.isArray(x.secilen_icaplar) && x.secilen_icaplar.length).forEach(x =>
    x.secilen_icaplar.forEach(s => { if (kalan[s.icap_id] !== undefined) kalan[s.icap_id] = Math.max(0, kalan[s.icap_id] - (s.dk || 0)); }));
  izl.filter(x => !(Array.isArray(x.secilen_icaplar) && x.secilen_icaplar.length)).forEach(x => {
    let ihtiyac = x.talep_edilen_dakika || 0;
    for (const k of liste) { if (ihtiyac <= 0) break; const al = Math.min(kalan[k.id], ihtiyac); kalan[k.id] -= al; ihtiyac -= al; }
  });
  return liste.filter(k => kalan[k.id] > 0).map(k => ({ id: k.id, bas: k.baslama_zamani, bit: k.bitis_zamani, toplam: k.toplam_dakika, kalan: kalan[k.id], aciklama: k.gorev_aciklamasi }));
}
function izinIcapListeHtml() {
  if (!izinIcapSecim.liste.length) return '<div class="bos" style="padding:12px">Bu yıl izne sayılabilecek onaylı icap yok.</div>';
  return izinIcapSecim.liste.map(k => {
    const sira = izinIcapSecim.secili.indexOf(k.id) + 1;
    return `<label class="icap-sec-satir${sira ? ' secili' : ''}">
      <input type="checkbox" ${sira ? 'checked' : ''} onchange="izinIcapToggle('${k.id}')">
      <span class="icap-sec-bilgi"><b>${esc(tarihYaz(k.bas))}</b> · ${esc(saatYaz(k.bas))}${k.bit ? ' → ' + (tarihYaz(k.bit) !== tarihYaz(k.bas) ? '<b>' + esc(tarihYaz(k.bit)) + '</b> · ' : '') + esc(saatYaz(k.bit)) : ''}${String(k.aciklama || '').replace('[MANUEL]', '').trim() ? '<br><small style="color:#64748b">' + esc(String(k.aciklama).replace('[MANUEL]', '').trim()) + '</small>' : ''}</span>
      <span class="icap-sec-sure">${dkYaz(k.kalan)}${k.kalan < k.toplam ? '<small>/' + dkYaz(k.toplam) + '</small>' : ''}</span></label>`;
  }).join('');
}
// Seçim planı: tıklama sırasıyla hedef süre dolana kadar alır; son icaptan yalnız gereken kısım kullanılır
function izinSecimPlani() {
  const hedef = izinTalepDakika();
  let ihtiyac = hedef, fazla = false; const parcalar = [];
  izinIcapSecim.secili.forEach(id => {
    const k = izinIcapSecim.liste.find(x => x.id === id); if (!k) return;
    if (ihtiyac <= 0) { fazla = true; return; }
    const al = Math.min(k.kalan, ihtiyac); parcalar.push({ icap_id: id, dk: al }); ihtiyac -= al;
  });
  return { hedef, parcalar, eksik: Math.max(0, ihtiyac), fazla, secilen: hedef - Math.max(0, ihtiyac) };
}
function izinIcapSecimGoster() {
  const p = izinSecimPlani(), el = document.getElementById('izinSecimDurum'); if (!el) return;
  let cls = 'icap-sec-durum', metin;
  if (!izinIcapSecim.secili.length) metin = `Hedef: ${dkYaz(p.hedef)} · henüz icap seçilmedi`;
  else if (p.fazla) { cls += ' hata'; metin = `Fazla icap seçtiniz — ${dkYaz(p.hedef)} doldu. Son seçilenleri kaldırın.`; }
  else if (p.eksik > 0) { cls += ' eksik'; metin = `Seçilen: ${dkYaz(p.secilen)} / ${dkYaz(p.hedef)} · ${dkYaz(p.eksik)} daha seçin`; }
  else { cls += ' tamam'; metin = `✓ ${dkYaz(p.hedef)} tamamlandı`; }
  el.className = cls; el.innerText = metin;
  const l = document.getElementById('izinIcapListe'); if (l) l.querySelectorAll('.icap-sec-satir').forEach((s, i) => s.classList.toggle('secili', izinIcapSecim.secili.includes(izinIcapSecim.liste[i]?.id)));
}
window.izinIcapToggle = function(id) {
  const i = izinIcapSecim.secili.indexOf(id);
  if (i >= 0) izinIcapSecim.secili.splice(i, 1); else izinIcapSecim.secili.push(id);
  izinIcapSecimGoster();
};
window.izinIcapOtomatikSec = function() {
  const hedef = izinTalepDakika(); let top = 0; izinIcapSecim.secili = [];
  for (const k of izinIcapSecim.liste) { if (top >= hedef) break; izinIcapSecim.secili.push(k.id); top += k.kalan; }
  const l = document.getElementById('izinIcapListe'); if (l) l.innerHTML = izinIcapListeHtml();
  izinIcapSecimGoster();
};

// Formdaki talebi dakikaya çevirir (işçi: tam gün, memur: saat)
function izinTalepDakika() {
  if (izinGunluk(mevcutPersonel.kadro)) {
    const g = Math.floor(parseFloat(document.getElementById('izinGun')?.value) || 0);
    return g > 0 ? g * IZIN_GUN_DK : 0;
  }
  const s = parseFloat(document.getElementById('izinSaat')?.value) || 0;
  return s > 0 ? Math.round(s * 60) : 0;
}


// ---------- İZİN ÇAKIŞMA KONTROLÜ (aynı vardiya personeli) ----------
const gunEkle = (tarih, n) => { const d = new Date(tarih + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const tarihTR = t => String(t).split('-').reverse().join('.');
// İŞÇİ KURALI: izinli olunan günler içinde Pazar günü bulunamaz. Dönen liste: aralıktaki Pazar günleri (boşsa kural sağlanıyor)
const pazarKurali = kadro => kadro === 'isci';
function pazarGunleri(tarih, dk) {
  const [b1, b2] = izinAraligi(tarih, dk), liste = [];
  for (let t = b1, n = 0; t <= b2 && n < 400; t = gunEkle(t, 1), n++) if (new Date(t + 'T12:00:00Z').getUTCDay() === 0) liste.push(t);
  return liste;
}
function izinAraligiYazi(tarih, dk) { const [c1, c2] = izinAraligi(tarih, dk); return c1 === c2 ? tarihTR(c1) : tarihTR(c1) + ' → ' + tarihTR(c2); }
function izinAraligi(tarih, dk) { const gun = Math.max(1, Math.ceil((dk || 0) / IZIN_GUN_DK)); return [tarih, gunEkle(tarih, gun - 1)]; }
// Aynı vardiyadaki diğer personelin (onaylı veya onay bekleyen) izinleriyle tarih çakışması
async function izinCakismalariGetir(personelId, vardiya, tarih, dk, haricId = null) {
  if (!vardiya || !tarih) return [];
  const [b1, b2] = izinAraligi(tarih, dk);
  try {
    const { data, error } = await sb.from('icap_izin_talepleri')
      .select('id, personel_id, izin_tarihi, talep_edilen_dakika, durum, personel:personel_id(ad_soyad, vardiya)')
      .in('durum', ['onay_bekliyor', 'onaylandi']).gte('izin_tarihi', gunEkle(b1, -30)).lte('izin_tarihi', b2);
    if (error) return [];
    return (data || []).filter(x => x.personel && x.personel.vardiya === vardiya && x.personel_id !== personelId && x.id !== haricId)
      .filter(x => { const [c1, c2] = izinAraligi(x.izin_tarihi, x.talep_edilen_dakika); return c1 <= b2 && c2 >= b1; });
  } catch (e) { return []; }
}
const cakismaSatirlari = liste => liste.map(x => {
  const [c1, c2] = izinAraligi(x.izin_tarihi, x.talep_edilen_dakika);
  return `• <b>${esc(x.personel.ad_soyad)}</b> — ${tarihTR(c1)}${c2 !== c1 ? ' → ' + tarihTR(c2) : ''} (${x.durum === 'onaylandi' ? 'onaylı izin' : 'onay bekliyor'})`;
}).join('<br>');
window.izinCakismaGuncelle = async function() {
  const el = document.getElementById('izinCakisma'); if (!el) return;
  const tarih = document.getElementById('izinTarih')?.value, dk = izinTalepDakika();
  const liste = await izinCakismalariGetir(mevcutPersonel.id, mevcutPersonel.vardiya, tarih, dk);
  if (!document.getElementById('izinCakisma')) return;
  el.innerHTML = liste.length ? `⚠️ <b>Çakışma uyarısı:</b> Aynı vardiyadan başka personel de bu tarihlerde izinli/izin talebinde.<br>${cakismaSatirlari(liste)}` : '';
  el.style.display = liste.length ? 'block' : 'none';
};

window.izinHesapGuncelle = function() {
  const isci = izinGunluk(mevcutPersonel.kadro);
  const dk = izinTalepDakika();
  const sonra = anlikKalanBakiye - dk;
  document.getElementById('hesaplananIzin').innerText = isci ? `${gunYaz(dk / IZIN_GUN_DK)} (${dk / 60} saat)` : dkYaz(dk);
  const el = document.getElementById('kalanIzin');
  el.innerText = dkYaz(sonra);
  el.style.color = sonra < 0 ? 'var(--red)' : 'var(--blue)';
  const pz = document.getElementById('izinPazar');
  if (pz) {
    const t = document.getElementById('izinTarih')?.value;
    const l = (pazarKurali(mevcutPersonel.kadro) && t && dk > 0) ? pazarGunleri(t, dk) : [];
    pz.innerHTML = l.length ? `🚫 <b>Pazar günü kuralı:</b> İşçi personelin izinli olduğu günler içinde Pazar günü bulunamaz (${l.map(tarihTR).join(', ')}). Tarihi veya gün sayısını değiştirin.` : '';
    pz.style.display = l.length ? 'block' : 'none';
  }
  window.izinCakismaGuncelle && izinCakismaGuncelle();
  izinIcapSecimGoster();
};

function izinTalepEt() { return tekSefer('izinTalep', izinTalepEtIc); }
async function izinTalepEtIc() {
  const isci = izinGunluk(mevcutPersonel.kadro);
  const toplamDk = izinTalepDakika();
  if (toplamDk <= 0) return toast(isci ? "En az 1 gün girin." : "Geçerli süre girin.");
  const tarih = document.getElementById('izinTarih').value;
  if (!tarih) return toast("Tarih seçin.");
  if (yilOf(tarih) !== bakiyeYili() || yilOf(izinAraligi(tarih, toplamDk)[1]) !== bakiyeYili())
    return toast(`İcap bakiyeleri her yıl 1 Ocak'ta sıfırlanır. İzin tarihleri ${bakiyeYili()} yılı içinde olmalıdır.`);
  if (pazarKurali(mevcutPersonel.kadro)) {
    const pz = pazarGunleri(tarih, toplamDk);
    if (pz.length) return toast(`İşçi personelde izinli olunan günler içinde Pazar günü olamaz (${pz.map(tarihTR).join(', ')}).`);
  }
  const eksiMi = (anlikKalanBakiye - toplamDk) < 0;

  // İcap seçimi: bakiyesi yeterli personel izin süresini (24 saat) seçtiği icaplarla tamamlamak zorunda
  const plan = izinSecimPlani();
  if (plan.fazla) return toast("Fazla icap seçtiniz. İzin süresi dolduktan sonraki icapların seçimini kaldırın.");
  if (!eksiMi && plan.eksik > 0) return toast(`İzin süresini tamamlamak için ${dkYaz(plan.eksik)} daha icap seçin.`);

  const cakisanlar = await izinCakismalariGetir(mevcutPersonel.id, mevcutPersonel.vardiya, tarih, toplamDk);
  if (cakisanlar.length) {
    const ad = cakisanlar.map(x => `• ${x.personel.ad_soyad} (${tarihTR(x.izin_tarihi)}${x.durum === 'onaylandi' ? ', onaylı' : ', onay bekliyor'})`).join('\n');
    if (!confirm(`⚠️ ÇAKIŞMA: Aynı vardiyadan şu personel bu tarihlerde izinli/izin talebinde:\n\n${ad}\n\nYine de talep gönderilsin mi? (Grup amiri çakışmayı görerek karar verecek.)`)) return;
  }

  if (eksiMi && mevcutPersonel.rol !== 'grup_amiri' && mevcutPersonel.rol !== 'super_admin') {
    if (!confirm("Bakiyeniz yetersiz! Eksi bakiyeye düşecek ve talep Grup Amiri onayına gidecek. Devam edilsin mi?")) return;
  }

  const kayit = {
      personel_id: mevcutPersonel.id,
      talep_edilen_dakika: toplamDk,
      izin_tarihi: tarih,
      aciklama: document.getElementById('izinAciklama').value,
      eksi_bakiye_mi: eksiMi
  };
  let { error } = await sb.from('icap_izin_talepleri').insert([{ ...kayit, secilen_icaplar: plan.parcalar }]);
  if (error && /secilen_icaplar/.test(error.message || '')) {
    // SQL güncellemesi henüz çalıştırılmamış: seçimsiz (eski) kayıt olarak gönder
    ({ error } = await sb.from('icap_izin_talepleri').insert([kayit]));
  }
  if (error) return toast("Talep gönderilemedi: " + error.message);

  document.getElementById('izinModal').remove();
  toast("İzin talebiniz Grup Amiri onayına iletildi.", "basari");
  await logEkle("İzin Talebi Oluşturdu", isci ? `${toplamDk / IZIN_GUN_DK} gün` : dkYaz(toplamDk));
  panelYukle();
}

async function hazirIcapciModalAc(varsayilanVardiya = null) {
  if (document.getElementById('hazirModal')) return;

  if (mevcutPersonel.rol === 'vardiya_cavusu') {
    if (!mevcutPersonel.vardiya) return toast("Vardiyanız sistemde tanımlı değil. Yöneticinize başvurun.");
    if (parseInt(mevcutPersonel.vardiya) === sistemAyar.aktif_vardiya) {
      return toast("Vardiyanız şu anda 24 saat esaslı nöbette olduğu için icapçı seçimi yapamazsınız. Lütfen nöbet değişimini bekleyin.");
    }
  }

  let vardiyaSecimiHtml = '';
  if (mevcutPersonel.rol !== 'vardiya_cavusu') {
    const v1 = sistemAyar.aktif_vardiya === 1;
    const v2 = sistemAyar.aktif_vardiya === 2;
    const v3 = sistemAyar.aktif_vardiya === 3;
    let defaultSec = varsayilanVardiya || (v1 ? 2 : (v2 ? 3 : 1));

    vardiyaSecimiHtml = `<div class="form-grup"><label>Hangi Vardiya İçin?</label><select id="secVardiya" onchange="hazirPersonelleriGetir()">
      <option value="1" ${v1 ? 'disabled' : (defaultSec === 1 ? 'selected' : '')}>1. Vardiya ${v1 ? '(Nöbette)' : ''}</option>
      <option value="2" ${v2 ? 'disabled' : (defaultSec === 2 ? 'selected' : '')}>2. Vardiya ${v2 ? '(Nöbette)' : ''}</option>
      <option value="3" ${v3 ? 'disabled' : (defaultSec === 3 ? 'selected' : '')}>3. Vardiya ${v3 ? '(Nöbette)' : ''}</option>
    </select></div>`;
  } else {
    vardiyaSecimiHtml = `<input type="hidden" id="secVardiya" value="${mevcutPersonel.vardiya}">`;
  }
  const html = `<div class="modal aktif" id="hazirModal"><div class="modal-content">
    <h3>🚨 İcap Görevli Personel Seçimi</h3>
    <p class="alt-not">İstirahat dönemi için 1 Er ve 1 Şoför seçiniz.</p>
    ${vardiyaSecimiHtml}
    <div id="hazirPersonelAlan"></div>
    <button type="button" class="btn btn-primary" onclick="hazirKaydet()">Seçimi Onayla</button>
    <button type="button" class="btn btn-link" onclick="document.getElementById('hazirModal').remove()">İptal</button>
  </div></div>`;
  document.body.insertAdjacentHTML('beforeend', html);
  hazirPersonelleriGetir();
}

async function hazirPersonelleriGetir() {
  const vardiya = parseInt(document.getElementById('secVardiya').value);
  if (isNaN(vardiya)) {
    document.getElementById('hazirPersonelAlan').innerHTML = '<div class="bos">Geçersiz vardiya. Lütfen yöneticinize başvurun.</div>';
    return;
  }

  if (vardiya === sistemAyar.aktif_vardiya) {
    document.getElementById('hazirPersonelAlan').innerHTML = `<div class="uyari" style="background:#fef2f2; border:1px solid #fecaca; color:#991b1b; padding:12px; border-radius:8px;">⚠️ <span><b>${vardiya}. Vardiya</b> şu anda 24 saat esaslı nöbette olduğu için icapçı seçilemez.</span></div>`;
    return;
  }

  const { data: personeller } = await sb.from('personel').select('*').eq('vardiya', vardiya);
  const liste = personeller || [];
  const filtrelenmisListe = liste.filter(p => p.rol !== 'grup_amiri');
  
  let erler = filtrelenmisListe.filter(p => p.nitelik === 'er');
  let soforler = filtrelenmisListe.filter(p => p.nitelik === 'sofor');

  if (mevcutPersonel.rol === 'vardiya_cavusu' && parseInt(mevcutPersonel.vardiya) === vardiya) {
    // Çavuş yalnızca kendi niteliğine göre listelenir (Er ise Er listesinde, Şoför ise Şoför listesinde)
    const nitelik = mevcutPersonel.nitelik;
    if ((nitelik === 'er' || !nitelik) && !erler.some(p => p.id === mevcutPersonel.id)) erler.push(mevcutPersonel);
    if (nitelik === 'sofor' && !soforler.some(p => p.id === mevcutPersonel.id)) soforler.push(mevcutPersonel);
  }
  
  document.getElementById('hazirPersonelAlan').innerHTML = `
    <div class="form-grup"><label>İtfaiye Eri / Çavuş</label>
      <select id="secEr">
        ${erler.length ? erler.map(e => `<option value="${e.id}">${esc(e.ad_soyad)} (${esc(rolAd(e.rol))})</option>`).join('') : '<option value="">Er bulunamadı</option>'}
      </select>
    </div>
    <div class="form-grup"><label>İtfaiye Şoförü / Çavuş</label>
      <select id="secSofor">
        ${soforler.length ? soforler.map(s => `<option value="${s.id}">${esc(s.ad_soyad)} (${esc(rolAd(s.rol))})</option>`).join('') : '<option value="">Şoför bulunamadı</option>'}
      </select>
    </div>`;
}

function hazirKaydet() { return tekSefer('hazirKaydet', hazirKaydetIc); }
async function hazirKaydetIc() {
  const vardiya = parseInt(document.getElementById('secVardiya').value);
  const erId = document.getElementById('secEr')?.value;
  const soforId = document.getElementById('secSofor')?.value;

  if (isNaN(vardiya)) return toast("Geçersiz vardiya. Lütfen yöneticinize başvurun.");
  if (vardiya === sistemAyar.aktif_vardiya) return toast("Nöbetçi vardiya (24 saat esaslı) icapçı olarak seçilemez!");
  if (mevcutPersonel.rol === 'vardiya_cavusu' && vardiya !== parseInt(mevcutPersonel.vardiya)) return toast("Vardiya çavuşu yalnızca kendi vardiyasının icap ekibini değiştirebilir.");
  if (!erId || !soforId) return toast("Lütfen personel seçin. (Er veya Şoför bulunamadıysa yöneticinize başvurun)");
  if (erId === soforId) return toast("Er ve Şoför aynı kişi olamaz. Lütfen farklı kişiler seçin."); 
  
  const simdi = new Date(); 
  const bitis = new Date(simdi.getTime() + (48 * 60 * 60 * 1000));

  const { data: yeniKayit, error: insertError } = await sb.from('hazir_icapcilar').insert([{ 
    vardiya: vardiya, 
    er_personel_id: erId, 
    sofor_personel_id: soforId, 
    baslangic_zamani: simdi.toISOString(), 
    bitis_zamani: bitis.toISOString(), 
    secen_cavus_id: mevcutPersonel.id,
    durum: 'aktif'
  }]).select();

  if (insertError) {
    toast("Kayıt hatası: " + insertError.message);
    return; 
  }

  if (yeniKayit && yeniKayit.length > 0) {
    await sb.from('hazir_icapcilar')
      .update({ durum: 'iptal' })
      .eq('vardiya', vardiya)
      .eq('durum', 'aktif')
      .neq('id', yeniKayit[0].id);
  }

  document.getElementById('hazirModal').remove();
  toast("İcapçılar belirlendi.", "basari");
  await logEkle("İcapçı Seçti", `${vardiya}. Vardiya`);
  panelYukle();
}

async function icapciEkipSil(id) {
  if (!confirm("Bu İcap Ekibini iptal etmek/silmek istediğinize emin misiniz?")) return;
  const { error } = await sb.from('hazir_icapcilar').update({ durum: 'iptal' }).eq('id', id);
  if (error) toast("Hata: " + error.message);
  else { 
    toast("İcap Ekibi silindi.", "basari"); 
    await logEkle("İcap Ekibi Sildi", "Süper Admin İşlemi"); 
    panelYukle(); 
  }
}

// ---------- SÜPER ADMİN PANELİ ----------
function adminPaneliAc(sekme = 'personel') {
  document.getElementById('adminModal')?.remove();
  const html = `<div class="modal aktif" id="adminModal" style="align-items:flex-start;padding-top:20px"><div class="modal-content" style="max-width:860px">
    <div class="modal-baslik">
      <h3>🛠️ Yönetim Paneli</h3>
      <button type="button" class="btn btn-outline btn-sm" onclick="document.getElementById('adminModal').remove()">Kapat ✕</button>
    </div>
    <div class="sekmeler">
      <button type="button" class="sekme aktif" id="tabBtnPersonel" onclick="adminTab('personel')">👥 Personel</button>
      <button type="button" class="sekme" id="tabBtnAyarlar" onclick="adminTab('ayarlar')">⚙️ Sistem Ayarları</button>
    </div>
    <div id="adminIcerik"></div>
  </div></div>`;
  document.body.insertAdjacentHTML('beforeend', html);
  adminTab(sekme);
}

async function adminTab(tab) {
  const el = document.getElementById('adminIcerik');
  document.getElementById('tabBtnPersonel')?.classList.toggle('aktif', tab === 'personel');
  document.getElementById('tabBtnAyarlar')?.classList.toggle('aktif', tab === 'ayarlar');
  el.innerHTML = '<div class="bos">Yükleniyor...</div>';

  if (tab === 'personel') {
    const { data: personeller } = await sb.from('personel').select('*').order('rol').order('vardiya');
    window._adminPersonelListesi = personeller || []; 

    el.innerHTML = `
      <div class="panel-kutu">
        <h4>Yeni Personel Ekle</h4>
        <div class="form-satir" style="margin-top:12px">
          <div class="form-grup"><label>Ad Soyad</label><input type="text" id="addAd" placeholder="Örn: Ahmet Yılmaz"></div>
          <div class="form-grup"><label>E-posta</label><input type="email" id="addEmail" placeholder="ahmet@gmail.com"></div>
          <div class="form-grup"><label>Rol (Yetki)</label>
            <select id="addRol">
              <option value="itfaiye_eri">İtfaiye Eri</option>
              <option value="itfaiye_soforu">İtfaiye Şoförü</option>
              <option value="vardiya_cavusu">Vardiya Çavuşu</option>
              <option value="grup_amiri">Grup Amiri</option>
              <option value="gunduz_85">Gündüz 8/5</option>
              <option value="gunduz_816">Gündüz 8/16</option>
              <option value="super_admin">Süper Admin</option>
            </select>
          </div>
          <div class="form-grup"><label>Görev Niteliği</label>
            <select id="addNitelik">
              <option value="er">Er</option>
              <option value="sofor">Şoför</option>
              <option value="yok">Yok (İdari)</option>
            </select>
          </div>
          <div class="form-grup"><label>Vardiya</label>
            <select id="addVardiya">
              <option value="">Gündüz / Yok</option>
              <option value="1">1. Vardiya</option>
              <option value="2">2. Vardiya</option>
              <option value="3">3. Vardiya</option>
            </select>
          </div>
          <div class="form-grup"><label>Sicil No (memur çizelgesi için)</label><input type="text" id="addSicil" inputmode="numeric" placeholder="Örn: 4143"></div>
          <div class="form-grup"><label>Kadro (Hak Çarpanı)</label>
            <select id="addKadro">
              <option value="isci">İşçi (Şirket Personeli)</option>
              <option value="memur">Memur (Birebir)</option>
            </select>
          </div>
        </div>
        <button type="button" class="btn btn-success" style="margin:0;width:auto" onclick="personelEkle()">➕ Personeli Kaydet</button>
      </div>

      <div class="panel-kutu" style="display:flex; justify-content:space-between; align-items:center; background:#fff; padding:12px 16px;">
        <h4 style="margin:0; font-size:14px; color:#30363d;">Personel Listesi</h4>
        <select id="adminVardiyaFiltre" onchange="filtrelePersonelListesi(this.value)" style="width:auto; padding:8px 12px; border-radius:8px; border:1.5px solid #d5dce5; font-size:13px; font-weight:700; color:#18202b; outline:none;">
          <option value="tumu">Tüm Personel</option>
          <option value="1">1. Vardiya</option>
          <option value="2">2. Vardiya</option>
          <option value="3">3. Vardiya</option>
          <option value="gunduz">Gündüz Personeli</option>
        </select>
      </div>

      <div class="tbl-wrap">
        <table class="tbl">
          <thead><tr><th>Ad Soyad</th><th>E-posta</th><th>Rol / Nitelik</th><th>Kadro</th><th>Sicil No</th><th>Vardiya</th><th>Durum</th><th class="sag">İşlemler · 5.7</th></tr></thead>
          <tbody id="adminPersonelTbody"></tbody>
        </table>
      </div>`;

    filtrelePersonelListesi('tumu');
    
  } else if (tab === 'ayarlar') {
    el.innerHTML = `
      <div class="panel-kutu">
        <h4>Aktif Vardiya</h4>
        <p class="alt-not">Otomasyonun kaçırdığı durumlarda aktif vardiyayı manuel değiştirebilirsiniz.</p>
        <div class="form-grup"><label>Şu Anki Aktif Vardiya</label><input type="number" id="ayarVardiya" value="${sistemAyar.aktif_vardiya}" min="1" max="3" style="max-width:120px"></div>
        <button type="button" class="btn btn-primary" style="width:auto;margin:0" onclick="ayarKaydet()">Ayarları Güncelle</button>
      </div>
      <div class="panel-kutu" style="background:var(--green-soft);border-color:#c3e6d6">
        <h4 style="color:var(--green)">📦 Yedek Yönetimi</h4>
        <p class="alt-not">Sistem her gece 22:00'de otomatik yedek alır. En son yedeği indirebilir veya daha önce aldığınız bir yedeği geri yükleyebilirsiniz.</p>
        <button type="button" class="btn btn-success" style="width:auto" onclick="sonYedegiIndir()">⬇ En Son Yedeği İndir</button>
        <hr style="border:0;border-top:1px dashed #b5dccb;margin:14px 0">
        <div class="uyari">⚠️ <span>Dikkat: Geri yükleme işlemi mevcut verilerle çakışabilir.</span></div>
        <input type="file" id="yedekGeriYukleInput" accept=".json" style="display:none" onchange="yedekGeriYukleIslem(event)">
        <button type="button" class="btn btn-kirmizi" style="width:auto;margin:0" onclick="yedekGeriYukleTetikle()">⬆ Yedek Dosyası Seç ve Geri Yükle</button>
      </div>`;
  }
}

function filtrelePersonelListesi(secim) {
  const tbody = document.getElementById('adminPersonelTbody');
  if (!tbody || !window._adminPersonelListesi) return;

  let filtrelenmisListe = window._adminPersonelListesi;

  if (secim !== 'tumu') {
    if (secim === 'gunduz') {
      filtrelenmisListe = filtrelenmisListe.filter(p => p.vardiya === null || p.vardiya === undefined);
    } else {
      filtrelenmisListe = filtrelenmisListe.filter(p => p.vardiya === parseInt(secim));
    }
  }

  let rows = '';
  if (filtrelenmisListe.length === 0) {
    rows = '<tr><td colspan="8" style="text-align:center; padding:20px; color:#8d97a5;">Bu vardiyada kayıtlı personel bulunamadı.</td></tr>';
  } else {
    filtrelenmisListe.forEach(p => {
      const vardiyaAd = p.vardiya ? p.vardiya + ". Vardiya" : "Gündüz";
      const durum = p.auth_user_id ? '<span class="rozet r-yesil">Hesap bağlı</span>' : '<span class="rozet r-turuncu">Hesap bağlı değil</span>';
      const nitelikAd = p.nitelik === 'sofor' ? '🚛 Şoför' : (p.nitelik === 'er' ? '👨‍🚒 Er' : '');
      const kadroSec = `<select class="kadro-sec" onchange="personelKadroDegistir('${p.id}', this.value)">
          ${!p.kadro ? '<option value="" selected disabled>Seçiniz</option>' : ''}
          <option value="isci" ${p.kadro === 'isci' ? 'selected' : ''}>İşçi</option>
          <option value="memur" ${p.kadro === 'memur' ? 'selected' : ''}>Memur</option>
        </select>`;

      rows += `<tr>
        <td class="hucre-isim">${esc(p.ad_soyad)}</td>
        <td>${esc(p.email)}</td>
        <td>${mevcutPersonel?.rol === 'super_admin' ? rolNitelikSecHtml(p) : `${rolRozet(p.rol)} <br><small style="color:#666">${nitelikAd}</small>`}</td>
        <td>${kadroSec}</td>
        <td><input type="text" class="sicil-input" value="${esc(p.sicil_no || '')}" inputmode="numeric" placeholder="Sicil" onchange="personelSicilKaydet('${p.id}', this.value)"></td>
        <td>${vardiyaAd}</td>
        <td>${durum}</td>
        <td class="sag">${mevcutPersonel?.rol==='super_admin'?`<div style="display:flex;gap:6px;min-width:144px">
         <button type="button" data-duzenle57 style="cursor:pointer;padding:10px;background:#e4efff;color:#154f9b;border:0;border-radius:9px;font-weight:700">Düzenle</button>
         ${p.auth_user_id!=null||p.rol==='super_admin'||String(p.id)===String(mevcutPersonel.id)?'<button type="button" disabled title="Korumalı kayıt" style="padding:10px;background:#eef1f5;color:#737e8b;border:0;border-radius:9px">Sil</button>':'<button type="button" data-sil57 style="cursor:pointer;padding:10px;background:#ffe7ea;color:#ab1a2a;border:0;border-radius:9px;font-weight:700">Sil</button>'}
         </div>`:''}</td>
      </tr>`;
    });
  }
  
  tbody.innerHTML = rows;
  filtrelenmisListe.forEach((p,i)=>{
    const r=tbody.rows[i];
    r?.querySelector('[data-duzenle57]')?.addEventListener('click',()=>personelPanel57(p,false));
    r?.querySelector('[data-sil57]')?.addEventListener('click',()=>personelPanel57(p,true));
  });
}

function personelEkle() { return tekSefer('personelEkle', personelEkleIc); }
async function personelEkleIc() {
  const ad = (document.getElementById('addAd').value || '').trim().replace(/\s+/g, ' ');
  const email = (document.getElementById('addEmail').value || '').trim().toLowerCase();
  const rol = document.getElementById('addRol').value;
  const nitelik = document.getElementById('addNitelik').value;
  const vardiya = document.getElementById('addVardiya').value;
  const kadro = document.getElementById('addKadro').value;
  
  if (!ad || !email) return toast("Lütfen tüm alanları doldurun.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return toast("Geçerli bir e-posta adresi girin.");
  if ((window._adminPersonelListesi || []).some(p => (p.email || '').toLowerCase() === email)) return toast("Bu e-posta ile kayıtlı personel zaten var.");
  
  const { error } = await sb.from('personel').insert([{ 
    ad_soyad: ad, 
    email: email, 
    rol: rol, 
    nitelik: nitelik, 
    vardiya: vardiya ? parseInt(vardiya) : null,
    kadro: kadro,
    sicil_no: (document.getElementById('addSicil')?.value || '').trim() || null
  }]);
  
  if (error) toast("Hata: " + error.message);
  else { toast("Personel başarıyla eklendi.", "basari"); await logEkle("Personel Ekledi", ad); adminTab('personel'); }
}

// ---------- ROL / GÖREV NİTELİĞİ DEĞİŞTİRME (yalnızca Süper Admin) ----------
// Kayıt aynı satırda güncellenir (id değişmez): geçmiş icap, izin ve bakiye kayıtları etkilenmez.
const ROL_SECENEKLERI = [['itfaiye_eri', 'İtfaiye Eri'], ['itfaiye_soforu', 'İtfaiye Şoförü'], ['vardiya_cavusu', 'Vardiya Çavuşu'], ['grup_amiri', 'Grup Amiri'], ['gunduz_85', 'Gündüz 8/5'], ['gunduz_816', 'Gündüz 8/16'], ['super_admin', 'Süper Admin']];
function rolNitelikSecHtml(p) {
  const kendi = mevcutPersonel && mevcutPersonel.id === p.id;
  return `<select class="kadro-sec" ${kendi ? 'disabled title="Kendi rolünüzü değiştiremezsiniz"' : ''} onchange="personelRolDegistir('${p.id}', this.value)">
      ${ROL_SECENEKLERI.map(([k, ad]) => `<option value="${k}" ${p.rol === k ? 'selected' : ''}>${ad}</option>`).join('')}
    </select>
    <select class="kadro-sec" style="margin-top:4px" onchange="personelNitelikDegistir('${p.id}', this.value)">
      <option value="" ${!p.nitelik ? 'selected' : ''}>Nitelik: —</option>
      <option value="er" ${p.nitelik === 'er' ? 'selected' : ''}>👨‍🚒 Er</option>
      <option value="sofor" ${p.nitelik === 'sofor' ? 'selected' : ''}>🚛 Şoför</option>
    </select>`;
}
async function personelRolDegistir(id, rol) {
  const p = (window._adminPersonelListesi || []).find(x => x.id === id);
  const yenile = () => filtrelePersonelListesi(document.getElementById('adminVardiyaFiltre')?.value || 'tumu');
  if (mevcutPersonel?.rol !== 'super_admin') { toast("Bu işlem yalnızca Süper Admin içindir."); return yenile(); }
  if (mevcutPersonel.id === id) { toast("Kendi rolünüzü değiştiremezsiniz."); return yenile(); }
  const adMap = Object.fromEntries(ROL_SECENEKLERI);
  if (!confirm(`${p?.ad_soyad || 'Personel'} rolü "${adMap[rol] || rol}" olarak değiştirilsin mi?\n\nGeçmiş icap, izin ve bakiye kayıtları etkilenmez; yalnızca bundan sonraki yetkileri değişir.`)) return yenile();
  const guncelle = { rol };
  if (rol === 'itfaiye_eri') guncelle.nitelik = 'er';          // Er ↔ Şoför dönüşümünde görev niteliği de uyumlu kalsın
  if (rol === 'itfaiye_soforu') guncelle.nitelik = 'sofor';
  const { error } = await sb.from('personel').update(guncelle).eq('id', id);
  if (error) { toast("Hata: " + error.message); return yenile(); }
  if (p) Object.assign(p, guncelle);
  toast("Rol güncellendi.", "basari");
  await logEkle("Rol Değiştirdi", `${p?.ad_soyad || ''}: ${adMap[rol] || rol}`);
  yenile();
}
async function personelNitelikDegistir(id, nitelik) {
  const p = (window._adminPersonelListesi || []).find(x => x.id === id);
  const yenile = () => filtrelePersonelListesi(document.getElementById('adminVardiyaFiltre')?.value || 'tumu');
  if (mevcutPersonel?.rol !== 'super_admin') { toast("Bu işlem yalnızca Süper Admin içindir."); return yenile(); }
  const ad = nitelik === 'er' ? 'Er' : nitelik === 'sofor' ? 'Şoför' : 'Belirtilmedi';
  if (!confirm(`${p?.ad_soyad || 'Personel'} görev niteliği "${ad}" olarak değiştirilsin mi?\n\nGeçmiş kayıtlar etkilenmez; icap ekibi seçiminde yeni niteliğine göre listelenir.`)) return yenile();
  const { error } = await sb.from('personel').update({ nitelik: nitelik || null }).eq('id', id);
  if (error) { toast("Hata: " + error.message); return yenile(); }
  if (p) p.nitelik = nitelik || null;
  toast("Görev niteliği güncellendi.", "basari");
  await logEkle("Nitelik Değiştirdi", `${p?.ad_soyad || ''}: ${ad}`);
  yenile();
}

async function personelKadroDegistir(id, kadro) {
  const p = (window._adminPersonelListesi || []).find(x => x.id === id);
  const yenile = () => filtrelePersonelListesi(document.getElementById('adminVardiyaFiltre')?.value || 'tumu');
  if (!confirm(`${p?.ad_soyad || 'Personel'} kadrosu "${kadroAd(kadro)}" olarak değiştirilsin mi?\n\nDikkat: Bakiye, personelin tüm geçmiş icap kayıtları üzerinden güncel kadroya göre yeniden hesaplanır.`)) return yenile();
  
  const { error } = await sb.from('personel').update({ kadro }).eq('id', id);
  if (error) { toast("Hata: " + error.message); return yenile(); }
  if (p) p.kadro = kadro;
  if (mevcutPersonel && mevcutPersonel.id === id) { mevcutPersonel.kadro = kadro; panelYukle(); }
  toast("Kadro güncellendi.", "basari");
  await logEkle("Kadro Değiştirdi", `${p?.ad_soyad || ''}: ${kadroAd(kadro)}`);
  yenile();
}

async function personelSicilKaydet(id, deger) {
  const sicil = (deger || '').trim() || null;
  const { error } = await sb.from('personel').update({ sicil_no: sicil }).eq('id', id);
  if (error) return toast("Sicil kaydedilemedi (sicil_no sütunu eklenmiş mi?): " + error.message);
  const p = (window._adminPersonelListesi || []).find(x => x.id === id); if (p) p.sicil_no = sicil;
  toast("Sicil no güncellendi.", "basari");
}

// İcap Yönetimi 5.7
function personelPanel57(kayit,sil) {
 if (!kayit || mevcutPersonel?.rol!=='super_admin' || document.getElementById('personel57')) return;
 const p={...kayit}, bagli=p.auth_user_id!=null;
 if(sil && (bagli || p.rol==='super_admin' || String(p.id)===String(mevcutPersonel.id))) return toast('Bu kayıt korunuyor.');
 const d=document.createElement('dialog');
 d.id='personel57';
 const sec=(liste,v)=>liste.map(([k,a])=>`<option value="${esc(k)}" ${String(v??'')===k?'selected':''}>${esc(a)}</option>`).join('');
 const sat=(ad,icerik)=>`<label>${ad}${icerik}</label>`;
 const renk=sil?'#ae202a':'#1558a3';
 d.innerHTML=`<style>
 #personel57{width:min(420px,94vw);box-sizing:border-box;max-height:91dvh;border:0;border-radius:20px;padding:20px;color:#17263c;background:white;overflow:auto;margin:auto;box-shadow:0 15px 60px #0003;text-align:left}
 #personel57::backdrop{background:#0d20368c}
 #personel57 label{display:block;font-size:13px;font-weight:700;margin-top:10px}
 #personel57 input,#personel57 select{display:block;width:100%;box-sizing:border-box;border:1px solid #ccd6e2;border-radius:9px;padding:9px;color:#15263b;background:white;font-size:16px;margin-top:4px}
 #personel57 input[readonly]{background:#eef2f6}
 #personel57 button{flex:1;border:none;border-radius:10px;padding:12px 5px;font-size:15px;font-weight:700;cursor:pointer}
 </style><form>
 <strong style="font-size:20px">${sil?'Personel kaydını sil':'Personeli düzenle'}</strong>
 <div style="margin:12px 0;padding:12px;background:#f1f5fa;border-radius:12px;overflow-wrap:anywhere">
 <b>${esc(p.ad_soyad)}</b><br>${esc(p.email||'E-posta yok')}<br>${esc(p.vardiya?p.vardiya+'. vardiya':'Gündüz')} · ${bagli?'Hesap bağlı':'Hesap bağlı değil'}<br><small>Kayıt no ${esc(p.id)}</small></div>
 ${sil?`<p>Yalnızca yukarıdaki kaydı kalıcı olarak silmek istiyor musun?</p>
 <label style="display:flex;align-items:center;gap:9px"><input style="width:20px;height:20px" type="checkbox" required>Bu kaydın hatalı olduğunu doğruladım.</label>`:
 sat('Ad soyad',`<input required name="ad" value="${esc(p.ad_soyad)}">`)+
 sat(bagli?'E-posta (hesaba bağlı)':'E-posta',`<input name="mail" ${bagli?'readonly':'required type="email"'} value="${esc(p.email)}">`)+
 sat('Sicil no',`<input name="sicil" value="${esc(p.sicil_no)}">`)+
 sat('Vardiya',`<select name="vardiya">${sec([['','Gündüz'],['1','1. vardiya'],['2','2. vardiya'],['3','3. vardiya']],p.vardiya)}</select>`)+
 sat('Kadro',`<select name="kadro">${sec([['','Seçiniz'],['isci','İşçi'],['memur','Memur']],p.kadro)}</select>`)}
 <div role="alert" style="color:#a51e2a;font-weight:600;margin:12px 0"></div>
 <div style="display:flex;gap:10px"><button type="button" style="background:#edf2f8;color:#243b56">Vazgeç</button><button style="background:${renk};color:white" type="submit">${sil?'Kaydı sil':'Kaydet'}</button></div></form>`;
 document.body.appendChild(d);
 const form=d.querySelector('form'),uyari=d.querySelector('[role=alert]');
 let mesgul=false;
 d.oncancel=e=>{if(mesgul)e.preventDefault()};
 d.onclose=()=>d.remove();
 d.querySelector('button').onclick=()=>d.close();
 form.onsubmit=async e=>{
 e.preventDefault();if(mesgul)return;
 mesgul=true;uyari.textContent='İşlem sürüyor…';
 const kilit=x=>form.querySelectorAll('button').forEach(b=>b.disabled=x);
 kilit(true);
 try{
 if(sil){
 const {data,error}=await sb.rpc('icap57_kayit_sil',{k_id:String(p.id),k_ad:p.ad_soyad,k_mail:p.email??null,k_vardiya:p.vardiya==null?null:String(p.vardiya),k_rol:p.rol});
 if(error)throw error;
 if(data!==String(p.id))throw Error('Silme doğrulanamadı. Listeyi yenileyin.');
 }else{
 const f=new FormData(form),ad=f.get('ad').trim(),email=f.get('mail').trim().toLowerCase();
 if(!ad)throw Error('Ad soyad gerekli.');
 const degis={ad_soyad:ad,sicil_no:f.get('sicil').trim()||null,vardiya:Number(f.get('vardiya'))||null};
 if(f.get('kadro'))degis.kadro=f.get('kadro');
 if(!bagli){
 if(window._adminPersonelListesi.some(x=>x.id!==p.id && x.email?.trim().toLowerCase()===email))throw Error('Bu e-posta zaten kayıtlı.');
 degis.email=email;
 }
 let q=sb.from('personel').update(degis).eq('id',p.id);
 for(const alan of ['auth_user_id','ad_soyad','email','sicil_no','vardiya','kadro','rol'])q=p[alan]==null?q.is(alan,null):q.eq(alan,p[alan]);
 const {data,error}=await q.select('id').single();
 if(error)throw error;
 if(String(data?.id)!==String(p.id))throw Error('Güncelleme doğrulanamadı.');
 }
 }catch(err){
 uyari.textContent=err.code==='PGRST202'?'Önce İcap projesinde 1-ICAP.sql dosyasını çalıştırın.':err.code==='PGRST116'?'Kayıt değişmiş veya erişim yok. Listeyi yenileyin.':err.message||'İşlem doğrulanamadı. Listeyi yenileyin.';
 mesgul=false;kilit(false);return;
 }
 d.close();
 toast(sil?'Kayıt silindi.':'Personel güncellendi.','basari');
 void logEkle(sil?'Personel Sildi':'Personel Düzenledi',p.ad_soyad+' · '+p.id);
 const filtre=document.getElementById('adminVardiyaFiltre')?.value;
 if(filtre){await adminTab('personel');const el=document.getElementById('adminVardiyaFiltre');if(el){el.value=filtre;filtrelePersonelListesi(filtre)}}
 };
 d.showModal();
}
async function ayarKaydet() {
  const yeniVardiya = parseInt(document.getElementById('ayarVardiya').value);
  if (![1, 2, 3].includes(yeniVardiya)) return toast("Vardiya 1, 2 veya 3 olabilir.");
  const { error } = await sb.from('sistem_ayarlari').update({ aktif_vardiya: yeniVardiya }).eq('id', 1);
  if (error) toast("Hata: " + error.message);
  else {
    sistemAyar.aktif_vardiya = yeniVardiya;
    await sb.from('hazir_icapcilar').update({ durum: 'iptal' }).eq('vardiya', yeniVardiya).eq('durum', 'aktif');
    panelYukle();
    document.getElementById('kpiVardiya').innerText = yeniVardiya + '. Vardiya';
    toast("Sistem ayarları güncellendi.", "basari");
    await logEkle("Vardiya Değiştirdi", `Yeni: ${yeniVardiya}. Vardiya`);
  }
}

// Supabase tek sorguda en fazla 1000 satır döner: sayfa sayfa tümünü çeker
async function tumSatirlariGetir(sorguUret) {
  const hepsi = []; const adim = 1000;
  for (let bas = 0; ; bas += adim) {
    const { data, error } = await sorguUret().range(bas, bas + adim - 1);
    if (error) throw error;
    hepsi.push(...(data || []));
    if (!data || data.length < adim) break;
  }
  return hepsi;
}
// Excel tarih hücresi: yerel saati olduğu gibi yazar (saat dilimi kayması olmasın)
const excelTarih = z => { const d = new Date(z); return new Date(d.getTime() - d.getTimezoneOffset() * 60000); };
const saatOndalik = dk => Math.round(((dk || 0) / 60) * 100) / 100;
const dosyaAdiTemiz = t => String(t).replace(/[ÇçĞğİıÖöŞşÜü]/g, c => ({ Ç: 'C', ç: 'c', Ğ: 'G', ğ: 'g', İ: 'I', ı: 'i', Ö: 'O', ö: 'o', Ş: 'S', ş: 's', Ü: 'U', ü: 'u' }[c])).replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
const vardiyaSirasi = p => p.vardiya ? parseInt(p.vardiya, 10) : 9;
const vardiyaEtiket = p => p.vardiya ? p.vardiya + '. Vardiya' : 'Gündüz';

// Tek sayfalık, yazdırmaya hazır profesyonel rapor kitabı üretir.
// satirlar: { t: 'v' veri | 'g' grup bandı | 'a' ara toplam | 't' genel toplam, d: [...] }
function raporKitabi({ baslik, meta, kolonlar, satirlar }) {
  const LACI = 'FF0F1823', KIRMIZI = 'FFC8102E', GRI = 'FFF3F5F8', CIZGI = { style: 'thin', color: { argb: 'FFD5DCE5' } };
  const kenar = { top: CIZGI, left: CIZGI, bottom: CIZGI, right: CIZGI };
  const dolgu = argb => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Seydişehir İtfaiyesi İcap Takip Sistemi'; wb.created = new Date();
  const ws = wb.addWorksheet('Rapor', {
    views: [{ state: 'frozen', ySplit: 5, showGridLines: false }],
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9, printTitlesRow: '5:5', margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.6, header: 0.3, footer: 0.3 } },
    headerFooter: { oddFooter: '&L&8Seydişehir İtfaiyesi – İcap Takip Sistemi&R&8Sayfa &P / &N' }
  });
  const son = kolonlar.length;
  ws.columns = kolonlar.map(k => ({ width: k.w }));
  const birlesikSatir = (no, deger, yuk, font, dg, hiza) => {
    ws.mergeCells(no, 1, no, son);
    const c = ws.getCell(no, 1); c.value = deger; c.font = font; c.alignment = { vertical: 'middle', horizontal: 'left', indent: 1, wrapText: true, ...(hiza || {}) };
    if (dg) for (let i = 1; i <= son; i++) ws.getCell(no, i).fill = dolgu(dg);
    ws.getRow(no).height = yuk;
  };
  birlesikSatir(1, 'SEYDİŞEHİR İTFAİYESİ  ·  İCAP TAKİP SİSTEMİ', 26, { name: 'Calibri', size: 12, bold: true, color: { argb: 'FFFFFFFF' } }, LACI);
  birlesikSatir(2, baslik, 30, { name: 'Calibri', size: 17, bold: true, color: { argb: KIRMIZI } });
  birlesikSatir(3, meta, 34, { name: 'Calibri', size: 10.5, color: { argb: 'FF475569' } });
  ws.getRow(4).height = 6;
  const h = ws.getRow(5); h.height = 36;
  kolonlar.forEach((k, i) => {
    const c = h.getCell(i + 1); c.value = k.b;
    c.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = dolgu(KIRMIZI);
    c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }; c.border = kenar;
  });
  let no = 6, zebra = 0;
  satirlar.forEach(st => {
    if (st.t === 'g') {
      ws.mergeCells(no, 1, no, son);
      const c = ws.getCell(no, 1); c.value = st.d; c.font = { name: 'Calibri', size: 11.5, bold: true, color: { argb: LACI } };
      c.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
      for (let i = 1; i <= son; i++) { const x = ws.getCell(no, i); x.fill = dolgu('FFDCE6F2'); x.border = kenar; }
      ws.getRow(no).height = 24; zebra = 0;
    } else {
      const r = ws.getRow(no); r.height = 22;
      if (st.t === 'v') zebra++;
      st.d.forEach((v, i) => {
        const c = r.getCell(i + 1); c.value = v; c.border = kenar;
        const kalin = st.t !== 'v';
        c.font = { name: 'Calibri', size: 11, bold: kalin, color: { argb: st.t === 't' ? 'FFFFFFFF' : 'FF0F1823' } };
        c.alignment = { vertical: 'middle', horizontal: kolonlar[i].h || 'left', wrapText: !!kolonlar[i].wrap, indent: (kolonlar[i].h || 'left') === 'left' ? 1 : 0 };
        if (kolonlar[i].fmt && typeof v !== 'string') c.numFmt = kolonlar[i].fmt;
        if (st.t === 't') c.fill = dolgu(LACI);
        else if (st.t === 'a') c.fill = dolgu('FFE6EBF2');
        else if (zebra % 2 === 0) c.fill = dolgu(GRI);
      });
    }
    no++;
  });
  return wb;
}
async function raporKaydet(wb, dosyaAd) {
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = dosyaAd; link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 15000);
}
const bekle = ms => new Promise(r => setTimeout(r, ms));

// Excel dosyaları yalnızca bellekte tutulur. Kullanıcı her dosyayı ayrı dokunuşla kaydeder.
const RAPOR_MIME60='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
let rpKabiliyet60=null, rpSira60=0;
const rpBekleyen60=new Map();
window.addEventListener('message', e=>{
  if(!ivtsMobil||e.origin!=='https://necipkut.github.io'||e.source!==window.parent)return;
  const d=e.data||{};
  if(d.tip==='icap-rapor-kabiliyet60')rpKabiliyet60={android:d.android===true,hazir:d.hazir===true,https63:d.https63===true};
  if(d.tip==='icap-rapor-sonuc60'){
    const x=rpBekleyen60.get(d.istek);
    if(x){rpBekleyen60.delete(d.istek);clearTimeout(x.zaman);x.resolve(d);}
  }
});
function rpKullanici60(sahip,modal) {
  return raporYetkili() && mevcutPersonel?.auth_user_id===sahip && document.getElementById('raporModal')===modal;
}
function rpNativeKaydet60(file,sahip) {
  return file.arrayBuffer().then(veri=>new Promise(resolve=>{
    const istek=String(++rpSira60);
    const zaman=setTimeout(()=>{rpBekleyen60.delete(istek);resolve({hata:'Kaydetme sonucu alınamadı. Dosyalar uygulamasını kontrol edin.'});},180000);
    rpBekleyen60.set(istek,{resolve,zaman});
    window.parent.postMessage({tip:'icap-rapor-kaydet60',istek,kim:sahip,ad:file.name,veri},'https://necipkut.github.io',[veri]);
  }));
}
// İVTS 6.0.3 — cihazda şifrele; tarayıcıya tek kullanımlık şifreli bağlantı ver.
function rpB64_63(buf) {
  let metin='';const b=new Uint8Array(buf);
  for(let i=0;i<b.length;i+=32768)metin+=String.fromCharCode(...b.subarray(i,i+32768));
  return btoa(metin);
}
async function rpHttpsKaydet63(file,sahip,modal) {
  if(!window.crypto?.subtle)throw Error('Güvenli şifreleme desteklenmiyor.');
  if(file.size>5*1024*1024)throw Error('Rapor 5 MB sınırını aşıyor. Tarih aralığını daraltın.');
  const ad=new TextEncoder().encode(file.name);
  if(!/^[A-Za-z0-9_-]{1,180}\.xlsx$/.test(file.name))throw Error('Geçersiz dosya adı.');
  const anahtar=crypto.getRandomValues(new Uint8Array(32)),iv=crypto.getRandomValues(new Uint8Array(12));
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',anahtar)),x=>x.toString(16).padStart(2,'0')).join('');
  const veri=new Uint8Array(await file.arrayBuffer());
  const paket=new Uint8Array(2+ad.length+veri.length);
  new DataView(paket.buffer).setUint16(0,ad.length);paket.set(ad,2);paket.set(veri,2+ad.length);
  const key=await crypto.subtle.importKey('raw',anahtar,{name:'AES-GCM'},false,['encrypt']);
  const sifre=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,paket);
  if(!rpKullanici60(sahip,modal))return false;
  const {data,error}=await sb.rpc('ivts63_rapor_hazirla',{p_hash:hash,p_iv:rpB64_63(iv),p_sifre:rpB64_63(sifre)});
  if(error||data!==true)throw Error('Güvenli bağlantı oluşturulamadı.');
  if(!rpKullanici60(sahip,modal))return false;
  const token=rpB64_63(anahtar).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  window.parent.postMessage({tip:'icap-rapor-link63',kim:sahip,token},'https://necipkut.github.io');
  return true;
}
// 6.0.4: Hazır dosyalar seçim formunun altında değil, ayrı ve görünür bir adımda.
function rpGorunum64(modal,hazir) {
  const panel=modal.querySelector('#rpDosyalar60');
  modal.querySelector('#rpSecim64').style.display=hazir?'none':'';
  panel.style.display=hazir?'':'none';
  modal.querySelector('#rpGeri64').style.display=hazir?'':'none';
  modal.querySelector('#rpBaslik64').textContent=hazir?'Excel raporları hazır':'📊 Raporlama';
  if(!hazir)panel.replaceChildren();
  modal.scrollTop=0;
  modal.querySelector('.modal-content').scrollTop=0;
}
function rpDosyaGoster60(file,sahip,modal,logDetay) {
  const panel=modal.querySelector('#rpDosyalar60');
  const satir=document.createElement('div');
  satir.style.cssText='padding:10px;margin-bottom:8px;border:1px solid #d4dde7;border-radius:10px;overflow-wrap:anywhere';
  const baslik=document.createElement('strong');
  baslik.textContent=file.name.startsWith('Bakiye_')?'Bakiye Raporu':file.name.startsWith('Icap_')?'İcap Detay Raporu':file.name.startsWith('Izin_')?'İzin Detay Raporu':'Excel Raporu';
  const isim=document.createElement('small');isim.textContent=file.name;isim.style.cssText='display:block;color:#64748b;font-size:11px;margin-top:3px;overflow-wrap:anywhere';
  const btn=document.createElement('button');btn.type='button';btn.className='btn btn-primary';btn.style.cssText='margin-top:8px;margin-bottom:0';btn.textContent=ivtsMobil&&rpKabiliyet60?.android&&!rpKabiliyet60.hazir?'Excel dosyasını indir':'Excel dosyasını kaydet';
  const durum=document.createElement('small');durum.style.display='block';durum.setAttribute('role','status');
  satir.append(baslik,isim,btn,durum);panel.append(satir);
  btn.onclick=async()=>{
    if(!rpKullanici60(sahip,modal))return toast('Rapor oturumu değişti. Yeniden oluşturun.');
    btn.disabled=true;
    try{
      if(ivtsMobil&&rpKabiliyet60?.android){
        if(!rpKabiliyet60.hazir){
          if(!rpKabiliyet60.https63){durum.textContent='Vaka Takip web güncellemesini alın ve tekrar deneyin.';return;}
          durum.textContent='Güvenli bağlantı hazırlanıyor…';
          const tamam=await rpHttpsKaydet63(file,sahip,modal);
          if(tamam&&rpKullanici60(sahip,modal)){durum.textContent='İndirme bağlantısı hazır. İki dakika içinde açın.';await logEkle('Rapor İndirme İsteği',logDetay);}
          return;
        }
        const r=await rpNativeKaydet60(file,sahip);
        if(!rpKullanici60(sahip,modal))return;
        if(r.kaydedildi){durum.textContent='Dosya kaydedildi.';await logEkle('Rapor İndirdi',logDetay);}
        else durum.textContent=r.iptal?'Kaydetme iptal edildi.':r.hata||'Dosya kaydedilemedi.';
      }else if(ivtsMobil&&navigator.share&&navigator.canShare?.({files:[file]})){
        // Kullanıcı dokunuşu ile iOS/uyumlu telefonların paylaşım / Dosyalara Kaydet penceresi.
        await navigator.share({files:[file]});
        if(rpKullanici60(sahip,modal)){durum.textContent='Dosya paylaşım işlemi tamamlandı.';await logEkle('Rapor Paylaştı',logDetay);}
      }else{
        // Normal tarayıcıda gerçek kullanıcı dokunuşu ve DOM'a ekli bağlantı.
        const url=URL.createObjectURL(file), link=document.createElement('a');
        link.href=url;link.download=file.name;link.style.display='none';
        document.body.appendChild(link);link.click();link.remove();
        setTimeout(()=>URL.revokeObjectURL(url),60000);
        durum.textContent='İndirme isteği gönderildi. Tarayıcınızın indirilenler bölümünü kontrol edin.';
        await logEkle('Rapor İndirme İsteği',logDetay);
      }
    }catch(e){if(rpKullanici60(sahip,modal))durum.textContent=e?.name==='AbortError'?'Kaydetme/paylaşma iptal edildi.':'Dosya kaydedilemedi. Tekrar deneyin.';}
    finally{btn.disabled=false;}
  };
}

async function raporIndir() {
  if (!raporYetkili()) return toast("Rapor alma yetkiniz yok.");
  const bas = document.getElementById('raporBaslangic').value;
  const bit = document.getElementById('raporBitis').value;
  if (!bas || !bit) return toast("Lütfen tarih aralığı seçin.");
  if (bas > bit) return toast("Başlangıç tarihi bitişten sonra olamaz.");
  const sec = { bakiye: document.getElementById('rpBakiye').checked, icap: document.getElementById('rpIcap').checked, izin: document.getElementById('rpIzin').checked };
  if (!sec.bakiye && !sec.icap && !sec.izin) return toast("En az bir rapor seçin.");
  const rpModal60=document.getElementById('raporModal'), rpBtn60=document.getElementById('rpIndirBtn');
  const rpSahip60=mevcutPersonel?.auth_user_id;
  if (!rpSahip60 || !rpModal60 || !rpBtn60 || rpBtn60.dataset.hazirlaniyor==='1') return;

  const kapsam = document.getElementById('rpKapsam').value, kisiId = document.getElementById('rpPersonel').value;
  let kisiler = raporPersonelleri.filter(p => kapsam === 'tum' || (kapsam === 'gunduz' ? !p.vardiya : String(p.vardiya) === String(kapsam)));
  if (mevcutPersonel.rol === 'vardiya_cavusu') kisiler = kisiler.filter(p => String(p.vardiya) === String(mevcutPersonel.vardiya));   // çavuş yalnızca kendi vardiyası
  if (kisiId) kisiler = kisiler.filter(p => p.id === kisiId);
  if (!kisiler.length) return toast("Seçilen kapsamda personel yok.");
  const ids = kisiler.map(p => p.id);
  const kapsamEtiket = kisiId ? kisiler[0].ad_soyad : (kapsam === 'tum' ? 'Tüm Personel' : kapsam === 'gunduz' ? 'Gündüz Personeli' : `${kapsam}. Vardiya`);
  const yil = parseInt(bit.slice(0, 4), 10);
  const trTarih = t => tarihTR(String(t).slice(0, 10));
  const hazirlayan = `${mevcutPersonel.ad_soyad} (${rolGoster(mevcutPersonel.rol)})`;
  const simdi = new Date().toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const metinMeta = donem => `${donem}   |   Kapsam: ${kapsamEtiket} (${kisiler.length} kişi)\nHazırlayan: ${hazirlayan}   |   Rapor tarihi: ${simdi}`;
  const kisiSirali = [...kisiler].sort((x, y) => vardiyaSirasi(x) - vardiyaSirasi(y) || x.ad_soyad.localeCompare(y.ad_soyad, 'tr'));
  const dosyaSon = `${dosyaAdiTemiz(kapsamEtiket)}`;

  try {
    rpBtn60.dataset.hazirlaniyor='1'; raporSecimGuncelle();
    rpModal60.querySelector('#rpDosyalar60').replaceChildren();
    toast("Raporlar hazırlanıyor...", "basari");
    await exceljsYukle();
    const basISO = new Date(bas + "T00:00:00").toISOString(), bitISO = new Date(bit + "T23:59:59").toISOString();
    const dosyalar = [];

    // ---- BAKİYE RAPORU ----
    if (sec.bakiye) {
      const [icaplar, izinler] = await Promise.all([
        tumSatirlariGetir(() => sb.from('icap_gorevleri').select('personel_id, baslama_zamani, toplam_dakika').eq('durum', 'onaylandi').in('personel_id', ids).gte('baslama_zamani', `${yil}-01-01T00:00:00`).lt('baslama_zamani', `${yil + 1}-01-01T00:00:00`).order('baslama_zamani', { ascending: true })),
        tumSatirlariGetir(() => sb.from('icap_izin_talepleri').select('personel_id, izin_tarihi, talep_edilen_dakika').eq('durum', 'onaylandi').in('personel_id', ids).gte('izin_tarihi', `${yil}-01-01`).lte('izin_tarihi', `${yil}-12-31`).order('izin_tarihi', { ascending: true }))
      ]);
      const icapMap = {}, izinMap = {};
      icaplar.forEach(i => (icapMap[i.personel_id] = icapMap[i.personel_id] || []).push(i));
      izinler.forEach(i => (izinMap[i.personel_id] = izinMap[i.personel_id] || []).push(i));
      const kol = [
        { b: 'Sıra', w: 7, h: 'center' }, { b: 'Ad Soyad', w: 30 }, { b: 'Rol', w: 19 }, { b: 'Vardiya', w: 12, h: 'center' }, { b: 'Kadro', w: 12, h: 'center' },
        { b: 'Toplam İcap\n(Saat)', w: 15, h: 'right', fmt: '0.00' }, { b: 'Kullanılan İzin\n(Saat)', w: 15, h: 'right', fmt: '0.00' },
        { b: 'Kalan Bakiye\n(Saat)', w: 15, h: 'right', fmt: '0.00' }, { b: 'Kalan Bakiye', w: 20 }, { b: 'Durum', w: 14, h: 'center' }
      ];
      const satirlar = []; let sira = 1, gIcap = 0, gIzin = 0;
      const gruplar = [...new Set(kisiSirali.map(vardiyaSirasi))];
      gruplar.forEach(g => {
        const grup = kisiSirali.filter(p => vardiyaSirasi(p) === g);
        satirlar.push({ t: 'g', d: g === 9 ? 'GÜNDÜZ PERSONELİ' : `${g}. VARDİYA` });
        let aIcap = 0, aIzin = 0;
        grup.forEach(p => {
          const bk = bakiyeHesapla(icapMap[p.id], izinMap[p.id], p.kadro, yil), eksi = bk.kalanDk < 0;
          aIcap += bk.toplamDk; aIzin += bk.kullanilanDk;
          satirlar.push({ t: 'v', d: [sira++, p.ad_soyad, rolGoster(p.rol), vardiyaEtiket(p), p.kadro ? kadroAd(p.kadro) : '—', saatOndalik(bk.toplamDk), saatOndalik(bk.kullanilanDk), saatOndalik(bk.kalanDk), dkYaz(bk.kalanDk), eksi ? 'Eksi bakiye' : (bk.toplamDk === 0 ? 'İcap yok' : 'Normal')] });
        });
        gIcap += aIcap; gIzin += aIzin;
        satirlar.push({ t: 'a', d: ['', (g === 9 ? 'Gündüz' : g + '. Vardiya') + ' toplamı', '', '', '', saatOndalik(aIcap), saatOndalik(aIzin), saatOndalik(aIcap - aIzin), dkYaz(aIcap - aIzin), ''] });
      });
      satirlar.push({ t: 't', d: ['', 'GENEL TOPLAM', '', '', '', saatOndalik(gIcap), saatOndalik(gIzin), saatOndalik(gIcap - gIzin), dkYaz(gIcap - gIzin), ''] });
      const wb = raporKitabi({ baslik: `İCAP BAKİYE RAPORU – ${yil}`, meta: metinMeta(`Bakiye yılı: ${yil} (bakiyeler her yıl 1 Ocak'ta sıfırlanır)`), kolonlar: kol, satirlar });
      dosyalar.push([wb, `Bakiye_Raporu_${yil}_${dosyaSon}.xlsx`]);
    }

    // ---- İCAP DETAY RAPORU ----
    if (sec.icap) {
      const icaplar = await tumSatirlariGetir(() => sb.from('icap_gorevleri').select('*').eq('durum', 'onaylandi').in('personel_id', ids).gte('baslama_zamani', basISO).lte('baslama_zamani', bitISO).order('baslama_zamani', { ascending: true }));
      const kol = [
        { b: 'Sıra', w: 7, h: 'center' }, { b: 'Başlama', w: 19, h: 'center', fmt: 'dd.mm.yyyy hh:mm' }, { b: 'Bitiş', w: 19, h: 'center', fmt: 'dd.mm.yyyy hh:mm' },
        { b: 'Görev / Açıklama', w: 40, wrap: true }, { b: 'Giriş Türü', w: 13, h: 'center' }, { b: 'Süre\n(Saat)', w: 13, h: 'right', fmt: '0.00' }, { b: 'Süre', w: 18 }
      ];
      const satirlar = []; let sira = 1, genel = 0, kisiSay = 0;
      kisiSirali.forEach(p => {
        const liste = icaplar.filter(i => i.personel_id === p.id); if (!liste.length) return;
        kisiSay++;
        satirlar.push({ t: 'g', d: `${p.ad_soyad.toLocaleUpperCase('tr-TR')}   ·   ${rolGoster(p.rol)}   ·   ${vardiyaEtiket(p)}   ·   ${p.kadro ? kadroAd(p.kadro) : '—'}` });
        let top = 0;
        liste.forEach(i => {
          const dk = i.toplam_dakika || 0; top += dk;
          const manuel = String(i.gorev_aciklamasi || '').startsWith('[MANUEL]');
          satirlar.push({ t: 'v', d: [sira++, excelTarih(i.baslama_zamani), i.bitis_zamani ? excelTarih(i.bitis_zamani) : '', String(i.gorev_aciklamasi || '').replace('[MANUEL]', '').trim(), manuel ? 'Manuel' : 'Panel', saatOndalik(dk), dkYaz(dk)] });
        });
        genel += top;
        satirlar.push({ t: 'a', d: ['', '', '', `${p.ad_soyad} toplamı (${liste.length} icap)`, '', saatOndalik(top), dkYaz(top)] });
      });
      if (!satirlar.length) satirlar.push({ t: 'g', d: 'Seçilen dönemde onaylı icap kaydı bulunamadı.' });
      else satirlar.push({ t: 't', d: ['', '', '', `GENEL TOPLAM (${kisiSay} kişi)`, '', saatOndalik(genel), dkYaz(genel)] });
      const wb = raporKitabi({ baslik: 'İCAP DETAY RAPORU', meta: metinMeta(`Dönem: ${trTarih(bas)} – ${trTarih(bit)}`), kolonlar: kol, satirlar });
      dosyalar.push([wb, `Icap_Detay_Raporu_${bas}_${bit}_${dosyaSon}.xlsx`]);
    }

    // ---- İZİN DETAY RAPORU ----
    if (sec.izin) {
      const izinler = await tumSatirlariGetir(() => sb.from('icap_izin_talepleri').select('*').eq('durum', 'onaylandi').in('personel_id', ids).gte('izin_tarihi', bas).lte('izin_tarihi', bit).order('izin_tarihi', { ascending: true }));
      const kol = [
        { b: 'Sıra', w: 7, h: 'center' }, { b: 'İzin Başlangıcı', w: 17, h: 'center', fmt: 'dd.mm.yyyy' }, { b: 'İzin Bitişi', w: 17, h: 'center', fmt: 'dd.mm.yyyy' },
        { b: 'Süre\n(Gün)', w: 11, h: 'right', fmt: '0.##' }, { b: 'Süre\n(Saat)', w: 12, h: 'right', fmt: '0.00' }, { b: 'Açıklama', w: 44, wrap: true }
      ];
      const satirlar = []; let sira = 1, gGun = 0, gDk = 0, kisiSay = 0;
      kisiSirali.forEach(p => {
        const liste = izinler.filter(z => z.personel_id === p.id); if (!liste.length) return;
        kisiSay++;
        satirlar.push({ t: 'g', d: `${p.ad_soyad.toLocaleUpperCase('tr-TR')}   ·   ${rolGoster(p.rol)}   ·   ${vardiyaEtiket(p)}   ·   ${p.kadro ? kadroAd(p.kadro) : '—'}` });
        let top = 0;
        liste.forEach(z => {
          const dk = z.talep_edilen_dakika || 0; top += dk;
          const [g1, g2] = izinAraligi(z.izin_tarihi, dk);
          satirlar.push({ t: 'v', d: [sira++, excelTarih(g1 + 'T00:00:00'), excelTarih(g2 + 'T00:00:00'), Math.round((dk / 1440) * 100) / 100, saatOndalik(dk), z.aciklama || ''] });
        });
        gDk += top;
        satirlar.push({ t: 'a', d: ['', '', `${p.ad_soyad} toplamı (${liste.length} izin)`, Math.round((top / 1440) * 100) / 100, saatOndalik(top), ''] });
      });
      if (!satirlar.length) satirlar.push({ t: 'g', d: 'Seçilen dönemde onaylı izin kaydı bulunamadı.' });
      else satirlar.push({ t: 't', d: ['', '', `GENEL TOPLAM (${kisiSay} kişi)`, Math.round((gDk / 1440) * 100) / 100, saatOndalik(gDk), ''] });
      const wb = raporKitabi({ baslik: 'İZİN DETAY RAPORU', meta: metinMeta(`Dönem: ${trTarih(bas)} – ${trTarih(bit)}`), kolonlar: kol, satirlar });
      dosyalar.push([wb, `Izin_Detay_Raporu_${bas}_${bit}_${dosyaSon}.xlsx`]);
    }

    if(!ivtsMobil){
      // Ayrı İcap Takip sayfasında çalışan indirme akışı aynen korunur.
      if(!rpKullanici60(rpSahip60,rpModal60))return;
      for (let i = 0; i < dosyalar.length; i++) { await raporKaydet(dosyalar[i][0], dosyalar[i][1]); if (i < dosyalar.length - 1) await bekle(900); }
      document.getElementById('raporModal')?.remove();
      toast(dosyalar.length > 1 ? `${dosyalar.length} rapor indirildi. Birden fazla dosya için tarayıcı izin isterse "İzin ver"e dokunun.` : "Rapor indirildi.", "basari");
      await logEkle("Rapor İndirdi", `${dosyalar.map(d => d[1].split('_')[0]).join(', ')} · ${kapsamEtiket} · ${bas} – ${bit}`);
      return;
    }
    const hazir=[];
    for(const [wb,ad] of dosyalar){
      if(!rpKullanici60(rpSahip60,rpModal60))return;
      const buf=await wb.xlsx.writeBuffer();
      hazir.push(new File([buf],ad,{type:RAPOR_MIME60}));
    }
    if(!rpKullanici60(rpSahip60,rpModal60))return;
    hazir.forEach(file=>rpDosyaGoster60(file,rpSahip60,rpModal60,`${file.name.split('_')[0]} · ${kapsamEtiket} · ${bas} – ${bit}`));
    rpGorunum64(rpModal60,true);
    toast('Excel hazır. Kaydetmek istediğiniz dosyanın düğmesine dokunun.','basari');
  } catch (e) { if(rpKullanici60(rpSahip60,rpModal60))toast("Rapor oluşturulamadı: " + (e.message || e)); }
  finally { if(document.getElementById('raporModal')===rpModal60){delete rpBtn60.dataset.hazirlaniyor;raporSecimGuncelle();} }
}

// ---------- YEDEKLEME / GERİ YÜKLEME ----------
async function veriYedekle() {
  toast("Yedek alınıyor, lütfen bekleyin...", "basari");
  try {
    const { error } = await sb.rpc('yedek_al');
    if (error) throw error;
    toast("Sistem başarıyla yedeklendi! (Supabase Bulut)", "basari");
    await logEkle("Manuel Yedek Aldı", "Buluta kaydedildi");
  } catch (e) {
    toast("Yedekleme hatası: " + e.message);
  }
}

async function sonYedegiIndir() {
  toast("Son yedek aranıyor...", "basari");
  const { data, error } = await sb.from('yedekler').select('*').order('tarih', { ascending: false }).limit(1).single();
  if (error || !data) { toast("Henüz kaydedilmiş bir yedek bulunamadı."); return; }

  const str = JSON.stringify(data.veri, null, 2);
  const blob = new Blob([str], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `${data.dosya_adi}.json`;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 15000); // mobilde indirme başlamadan adres silinmesin
  toast("Yedek dosyası indirildi.", "basari");
}

function yedekGeriYukleTetikle() { document.getElementById('yedekGeriYukleInput').click(); }

async function yedekGeriYukleIslem(event) {
  const file = event.target.files[0];
  if (!file) return;

  if (!confirm("DİKKAT! Mevcut verilerinizin üzerine yedekteki veriler yazılacaktır. İşleme devam etmek istiyor musunuz?")) {
    event.target.value = '';
    return;
  }

  toast("Yedek dosyası okunuyor...", "basari");
  const reader = new FileReader();

  reader.onload = async (e) => {
    try {
      const icerik = JSON.parse(e.target.result);
      if (!icerik.personel || !icerik.icap_gorevleri) throw new Error("Geçersiz yedek dosyası formatı!");

      // Her tablo sırayla yüklenir; hata olursa "başarılı" denmez, hangi tabloda sorun olduğu gösterilir
      const yukle = async (etiket, tablo, veri, ayar) => {
        if (!Array.isArray(veri) || !veri.length) return;
        toast(`${etiket} yükleniyor...`, "basari");
        for (let i = 0; i < veri.length; i += 500) {
          const { error } = await sb.from(tablo).upsert(veri.slice(i, i + 500), ayar);
          if (error) throw new Error(`${etiket}: ${error.message}`);
        }
      };
      await yukle("Personeller", 'personel', icerik.personel, { onConflict: 'id' });
      await yukle("İcap kayıtları", 'icap_gorevleri', icerik.icap_gorevleri, { onConflict: 'id' });
      await yukle("İzin talepleri", 'icap_izin_talepleri', icerik.izin_talepleri, { onConflict: 'id' });
      await yukle("İcapçılar", 'hazir_icapcilar', icerik.hazir_icapcilar, { onConflict: 'id' });
      try { await yukle("Sistem hareketleri", 'log_kayitlari', icerik.log_kayitlari, { onConflict: 'id', ignoreDuplicates: true }); }
      catch (logErr) { console.warn("Loglar yüklenemedi:", logErr.message); }

      await logEkle("Yedek Geri Yükledi", file.name);
      toast("Sistem başarıyla geri yüklendi!", "basari");
      setTimeout(() => window.location.reload(), 2000);
    } catch (err) {
      alert("Geri Yükleme Hatası: " + err.message);
    }
    event.target.value = '';
  };

  reader.readAsText(file);
}

// Vaka giriş ekranından gelen kayıt bağlantısı
if (window.top === window && new URLSearchParams(location.search).get('islem') === 'kayit') ekranDegistir('ekranKayit');
// Sayfa açılışında oturum kontrolü
if (sb) {
  if(!ivtsMobil) sb.auth.getSession().then(({ data: { session } }) => { if (session) oturumBaslat(session.user); });
  // Oturum süresi dolarsa / başka sekmede çıkış yapılırsa giriş ekranına dön
  sb.auth.onAuthStateChange((olay) => { if (olay === 'SIGNED_OUT' && mevcutPersonel) setTimeout(()=>cikisYap(false),0); });
} else {
  document.addEventListener('DOMContentLoaded', () => { const h = document.getElementById('girisHata'); if (h) h.innerText = 'Sistem yüklenemedi. İnternet bağlantınızı kontrol edip sayfayı yenileyin.'; });
}
baglantiDurumu();


// Mobil ortak oturum köprüsü — 21.12.2026
(() => {
  if (window.parent === window) return;
  if(ivtsMobil){
    const form=document.getElementById('girisForm');
    for(const input of form.querySelectorAll('input')) input.disabled=true;
    const btn=form.querySelector('button[type=submit]');
    if(btn) btn.textContent='Yeniden bağlan';
    document.getElementById('girisHata').innerText='İVTS oturumu bekleniyor…';
  }
  const origin = 'https://necipkut.github.io';
  const haber = m => window.parent.postMessage(m, origin);
  let busy = false, kapaniyor = false;
  window.addEventListener('message', async e => {
    if (e.origin !== origin || e.source !== window.parent || !sb) return;
    const d = e.data || {};
    if (d.tip === 'cikis') {
      kapaniyor = true;
      try { await cikisYap(false); } finally { kapaniyor = false; }
      return;
    }
    if (d.tip !== 'icap-oturum' || !d.access_token || !d.refresh_token || busy || kapaniyor) return;
    busy = true;
    try {
      const { data, error } = await sb.auth.setSession({access_token: d.access_token, refresh_token: d.refresh_token});
      if (error || !data.session) throw error || new Error('Oturum yok');
      if (mevcutPersonel && mevcutPersonel.auth_user_id !== data.user.id) {
        document.getElementById('raporModal')?.remove();
        document.getElementById('manuel627')?.remove();
        document.getElementById('bakiyeOzet627')?.remove();
        manuelKullanabilir627 = false;
        mevcutPersonel = null;
        if (realtimeKanal) await sb.removeChannel(realtimeKanal);
        realtimeKanal = null;
        widgetKapat();
      }
      await oturumBaslat(data.session.user);
      if (!mevcutPersonel || mevcutPersonel.auth_user_id !== data.session.user.id) throw new Error('Personel oturumu açılmadı');
      if(!ivtsMobil) haber({tip:'icap-token', access_token:data.session.access_token, refresh_token:data.session.refresh_token, eposta:data.session.user.email});
      haber({tip:'icap-oturum-tamam'});
    } catch (err) { haber({tip:'icap-durum', m:'İcap giriş hatası: ' + err.message}); }
    finally { busy = false; }
  });
  if (sb) sb.auth.onAuthStateChange((olay, session) => {
    if (!ivtsMobil && olay === 'TOKEN_REFRESHED' && session) haber({tip:'icap-token', access_token:session.access_token, refresh_token:session.refresh_token, eposta:session.user.email});
    if (olay === 'SIGNED_OUT' && !kapaniyor && ivtsMobil) haber({tip:'icap-yenile'});
  });
  haber({tip:'icap-durum', m:sb ? 'İcap oturum köprüsü hazır' : 'Supabase istemcisi yüklenemedi'});
})();
