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

  ekranDegistir('ekranUygulama');
  panelYukle();
  realtimeBaslat();
}

async function cikisYap(manuel=true) {
  if(manuel && ivtsMobil){
    window.parent.postMessage({tip:'icap-manuel-cikis'},'https://necipkut.github.io');
    return;
  }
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
      <div class="ozet-kutu ist${ist ? ' var' : ''}"><div class="ozet-sayi" id="aktifIcapSayisi">${ist}</div><div class="ozet-etiket">İstasyondaki Aktif İcapçı Kişi Sayısı</div></div>
    </div>`;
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
 if(!kim||window.parent===window) return null;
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
 // Explicit choice. Never guess when multiple cases exist.
 return await new Promise(resolve=>{
  const shade=document.createElement('div');shade.className='modal';shade.style.cssText='position:fixed;inset:0;background:#0f172a99;z-index:99999;display:flex;align-items:center;justify-content:center;padding:16px';
  const box=document.createElement('div');box.style.cssText='width:min(100%,400px);background:#fff;color:#17202b;border-radius:18px;padding:20px;box-shadow:0 10px 40px #0004';box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');box.setAttribute('aria-label','İlgili vaka');
  const h=document.createElement('h3');h.textContent='İlgili Vaka';
  const p=document.createElement('p');p.textContent='Görev tamamlanınca doğru personele hatırlatma gönderilmesi için vakayı seçin.';
  const select=document.createElement('select');select.setAttribute('aria-label','İlgili vaka');select.style.cssText='width:100%;min-height:48px;padding:8px;border:1px solid #cbd5e1;border-radius:10px;font-size:16px;background:white;color:#17202b';
  const option=(value,label)=>{const o=document.createElement('option');o.value=value;o.textContent=label;select.append(o)};
  option('','Vaka seçin');for(const id of [...new Set(data.ids)])option(id,'Vaka #'+id);
  option('bagimsiz','Vaka bağlantısı olmadan çağır');
  select.value=data.ids.includes(data.onerilen)?data.onerilen:data.ids.length===1?data.ids[0]:'';
  const actions=document.createElement('div');actions.style.cssText='display:flex;gap:8px;margin-top:14px';
  const cancel=document.createElement('button');cancel.type='button';cancel.textContent='Vazgeç';cancel.style.cssText='flex:1;padding:12px;border:1px solid #cbd5e1;border-radius:10px;background:white;color:#17202b;font-weight:700';
  const ok=document.createElement('button');ok.type='button';ok.textContent='Devam';ok.style.cssText='flex:1;padding:12px;border:0;border-radius:10px;background:#17653f;color:white;font-weight:700';
  const bitir=x=>{clearInterval(watch);shade.remove();resolve(x)};
  const watch=setInterval(()=>{if(mevcutPersonel?.id!==sahip||!shade.isConnected)bitir(undefined)},300);
  cancel.onclick=()=>bitir(undefined);ok.onclick=()=>{if(select.value)bitir(select.value==='bagimsiz'?null:select.value)};
  const kontrol=()=>{ok.disabled=!select.value;ok.style.opacity=ok.disabled?'.5':'1'};select.onchange=kontrol;kontrol();
  actions.append(cancel,ok);box.append(h,p,select,actions);shade.append(box);document.body.append(shade);select.focus();
 });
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
  button.textContent=ekip52Mesgul?'Çağrı gönderiliyor…':adet?'İcap Personeli Çağrısı Yap ('+adet+' kişi)':'İcap Personeli Çağrısı Yap';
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
   const ilgili=vaka?'İlgili vaka: #'+vaka:'Vaka bağlantısı yok; otomatik sonlandırma hatırlatması gönderilmez.';
   if(!confirm(secim.map(x=>x.ad+' ('+x.v+'. Vardiya)').join('\n')+'\n\n'+ilgili+'\n\nSeçilen personel için tüm aktif personelin kayıtlı cihazlarına çağrı bildirimi gönderilsin mi? Görev süresi başlamaz.'))return;
   denendi=true;
   const session=(await sb.auth.getSession()).data?.session;
   if(!session?.access_token){toast('Oturum doğrulanamadı. Çağrı gönderilmedi.');return}
   if(mevcutPersonel?.id!==sahip||session.user?.id!==mevcutPersonel?.auth_user_id)return;
   const endpoint=vaka?'ivts-icap-cagri-vaka':'ivts-icap-cagri';
   const response=await fetch('https://gnufozcowbsrhcxbwhkf.supabase.co/functions/v1/'+endpoint,{
    method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
    body:JSON.stringify(vaka?{secim,vaka_no:vaka}:{secim}),signal:AbortSignal.timeout(45000)
   });
   const result=await response.json();
   toast(result.msg||'Çağrı sonucu alınamadı.',response.ok?'bilgi':'hata');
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
      { metin: 'Yangın', resim: IKN_YANGIN, emoji: '🔥' },
      { metin: 'Arama Kurtarma', resim: IKN_KURTARMA, emoji: '🆘' },
      { metin: 'Diğer Görevler', resim: IKN_DIGER, emoji: '🚰' }
    ];

    gorevHtml += `<div class="icap-kart icap-yeni ${!baslatabilir ? 'kilitli' : ''}">
      <div class="icap-ust"><div class="icap-ikon">🚨</div>
        <div class="icap-ust-metin"><div class="icap-baslik">Yeni İcap Görevi</div><div class="icap-alt">Görev türünü seçin, tek dokunuşla başlatın</div></div>
        <span class="durum-pil ${baslatabilir ? 'hazir' : 'kilit'}">${baslatabilir ? '● HAZIR' : '🔒 KİLİTLİ'}</span></div>
      ${!baslatabilir ? `<div class="uyari">⚠️ <span>${esc(uyari)}</span></div>` : ''}
      <div class="adim-etiket">GÖREV TÜRÜ</div>
      <div class="hizli-sec">
        ${hizliGorevler.map(h => `
          <button type="button" class="hizli-btn" data-metin="${h.metin}" ${!baslatabilir ? 'disabled' : ''} onclick="hizliAciklama(this)">
            <img src="${h.resim}" alt="${h.metin}" loading="eager" onerror="if(!this.dataset.yedek){this.dataset.yedek=1;this.src=IKN_RAW+'${h.resim}';return;} this.style.display='none'; this.nextElementSibling.style.fontSize='36px'; this.nextElementSibling.innerText = '${h.emoji}';">
            <span>${h.metin === 'Arama Kurtarma' ? 'Arama<br>Kurtarma' : h.metin === 'Diğer Görevler' ? 'Diğer<br>Görevler' : h.metin}</span>
          </button>`).join('')}
      </div>
      <div class="adim-etiket">AÇIKLAMA</div>
      <textarea id="gorevAciklama" rows="2" placeholder="Açıklama (isteğe bağlı)" ${!baslatabilir ? 'disabled' : ''}></textarea>
      <button type="button" class="icap-baslat" onclick="icapBaslat()" ${!baslatabilir ? 'disabled' : ''}>▶ İCAP GÖREVİNİ BAŞLAT</button>
      <details class="manuel-kutu" id="mnDetay">
        <summary><span class="manuel-simge">🕒</span><span class="manuel-baslik">Manuel İcap Girişi</span><span class="manuel-ok">⌄</span></summary>
        <div class="manuel-ic">
          <div class="manuel-not">İcap görevini panelden başlatmayı yada bitirmeyi unutursanız manuel giriş panelinden başlama - bitiş saat ve tarih girebilirsiniz. Kaydedilen bilgiler onaya gider.</div>
          <div class="manuel-grup"><div class="manuel-grup-baslik">BAŞLAMA</div>
            <div class="manuel-satir">
              <label><span>Tarih</span>${tarihInputHtml('mnGunB', 'manuelOzetGuncelle()')}</label>
              <label><span>Saat</span><input type="time" id="mnSaatB" step="60" onchange="manuelOzetGuncelle()"></label>
            </div>
          </div>
          <div class="manuel-grup"><div class="manuel-grup-baslik">BİTİŞ</div>
            <div class="manuel-satir">
              <label><span>Tarih</span>${tarihInputHtml('mnGunS', 'manuelOzetGuncelle()')}</label>
              <label><span>Saat</span><input type="time" id="mnSaatS" step="60" onchange="manuelOzetGuncelle()"></label>
            </div>
          </div>
          <div class="manuel-ozet" id="mnOzet">Başlama ve bitiş saatini seçin.</div>
          <button type="button" class="manuel-kaydet" onclick="icapManuelKaydet()">✓ MANUEL İCABI KAYDET</button>
        </div>
      </details>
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
            <label class="ekip-uye" style="cursor:pointer;gap:8px;min-height:42px"><input type="checkbox" disabled data-ekip52-kisi="${esc(h.id)}:er" aria-label="${esc(erAd)} çağrı için seç" style="width:21px;height:21px;flex:none;accent-color:#b51624"><span class="ekip-uye-ikon">${IKON.er}</span><div><div class="ekip-uye-rol">İTFAİYE ERİ</div><div class="ekip-uye-ad">${esc(erAd)}</div><small data-ekip52-durum style="display:block;color:#795820;font-size:10px"></small></div></label>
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
    gorevHtml += `<div class="kart ekip-panel">
      <div class="panel-ust"><div class="panel-ikon">${IKON.ekip}</div>
        <div class="panel-ust-metin"><div class="panel-baslik">İcap Görevli Personel</div><div class="panel-alt">Nöbet dışı vardiyaların icap ekipleri</div></div>
        ${ekipSayi > 0 ? `<span class="rozet r-yesil">${ekipSayi} ekip</span>` : ''}</div>
      ${secilenlerHtml}
      ${ekipSayi ? '<button type="button" disabled data-ekip52-gonder style="display:block;width:100%;min-height:46px;margin:6px 0 14px;padding:10px;border:0;border-radius:12px;background:#b51624;font:700 15px system-ui;color:white;cursor:pointer">Çağrı kontrol ediliyor…</button>' : ''}
      ${salt ? '' : `<button type="button" class="ekip-degistir" onclick="hazirIcapciModalAc()">${IKON.ekip}<span>İcap Görevli Personel Seç</span></button>`}
    </div>`;
  }

  if (yoneticiMi(rol)) {
    let query = sb.from('icap_gorevleri').select('*, personel:personel_id(ad_soyad, rol, vardiya, kadro)').eq('durum', 'onay_bekliyor');
    if (rol === 'vardiya_cavusu') query = query.eq('vardiya', mevcutPersonel.vardiya);
    let { data: bekleyenler } = await query;
    // Vardiya çavuşu yalnızca Er/Şoför icaplarını onaylar; çavuş icaplarını (kendisininki dahil) Grup Amiri onaylar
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
  hizliIslemleriCiz(rol, bekleyenSayi);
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

function hizliIslemleriCiz(rol, bekleyenSayi) {
  const kutu = document.getElementById('hizliIslemler');
  if (!kutu) return;
  const yonetici = yoneticiMi(rol);
  const tuslar = [];
  const ekle = (renk, ikon, metin, onclick, sayac = 0) => tuslar.push({ renk, ikon, metin, onclick, sayac });

  ekle('a-yesil', IKON.bakiye, 'Bakiyem', "panelAc('kisiselBakiyeKart','İcap Bakiyem')");
  ekle('a-mor', IKON.izin, 'İzin Talebi', 'izinModalAc()');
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
    return `<button type="button" class="aksiyon-btn ${t.renk}" onclick="${t.onclick}">${sayacHtml}${t.ikon}<span>${t.metin}</span></button>`;
  }).join('');

  kutu.innerHTML = `<div class="hizli-islem-kart">
    <div class="hizli-islem-baslik">Hızlı İşlemler <span>${esc(rolGoster(rol))}</span></div>
    <div class="aksiyon-grid">${butonlar}</div>
  </div>`;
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
  document.querySelectorAll('.hizli-btn').forEach(b => b.classList.remove('secili'));
  if (secili) { ta.value = ''; return; }
  btn.classList.add('secili');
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
  // Er/Şoför icabını vardiya çavuşu, Vardiya Çavuşu icabını Grup Amiri onaylar; yalnız Grup Amiri/Süper Admin kendi icabı otomatik onaylanır
  const otomatikOnay = ['grup_amiri', 'super_admin'].includes(mevcutPersonel.rol);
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
const FORM_ALANLARI = ['mnGunB', 'mnSaatB', 'mnGunS', 'mnSaatS', 'mbGun', 'mbSaat', 'gorevAciklama'];
const FORM_DETAYLARI = ['mnDetay', 'mbDetay'];
function formDurumKaydet() {
  const o = { alan: {}, acik: {} };
  FORM_ALANLARI.forEach(id => { const e = document.getElementById(id); if (e) o.alan[id] = e.value; });
  FORM_DETAYLARI.forEach(id => { const e = document.getElementById(id); if (e) o.acik[id] = e.open; });
  return o;
}
function formDurumYukle(o) {
  if (!o) return;
  FORM_ALANLARI.forEach(id => { const e = document.getElementById(id); if (e && o.alan[id] !== undefined) e.value = o.alan[id]; });
  FORM_DETAYLARI.forEach(id => { const e = document.getElementById(id); if (e && o.acik[id]) e.open = true; });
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
  const b = tarihSaatOku('mnGunB', 'mnSaatB'), s = tarihSaatOku('mnGunS', 'mnSaatS');
  if (!b || !s) return toast("Başlama ve bitiş saatini seçin.");
  const dk = Math.round((s - b) / 60000);
  if (dk <= 0) return toast("Bitiş zamanı başlamadan sonra olmalı.");
  if (s > new Date()) return toast("Bitiş zamanı gelecekte olamaz.");

  // Kendi diğer icap kayıtlarıyla çakışma kontrolü
  const arama = new Date(b.getTime() - 48 * 3600 * 1000).toISOString();
  const { data: mevcut } = await sb.from('icap_gorevleri').select('baslama_zamani, bitis_zamani, durum').eq('personel_id', mevcutPersonel.id).in('durum', ['aktif', 'onay_bekliyor', 'onaylandi']).gte('baslama_zamani', arama);
  const cakisan = (mevcut || []).find(k => {
    const k1 = new Date(k.baslama_zamani), k2 = k.bitis_zamani ? new Date(k.bitis_zamani) : new Date(8640000000000000);
    return b < k2 && s > k1;
  });
  if (cakisan) return toast("Bu saat aralığı mevcut bir icap kaydınızla çakışıyor.");

  const aciklama = (document.getElementById('gorevAciklama')?.value || '').trim();
  const bas = `${tarihYaz(b)} ${saatYaz(b)}`, bit = `${tarihYaz(s)} ${saatYaz(s)}`;
  if (!confirm(`Manuel icap kaydedilsin mi?\n\nBaşlama: ${bas}\nBitiş: ${bit}\nSüre: ${dkYaz(dk)}`)) return;

  // Er/Şoför icabını vardiya çavuşu, Vardiya Çavuşu icabını Grup Amiri onaylar; yalnız Grup Amiri/Süper Admin kendi icabı otomatik onaylanır
  const otomatikOnay = ['grup_amiri', 'super_admin'].includes(mevcutPersonel.rol);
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
  if (error) return toast("Manuel icap kaydedilemedi: " + error.message);

  toast(otomatikOnay ? "Manuel icap kaydedildi." : "Manuel icap onaya gönderildi.", "basari");
  await logEkle("Manuel İcap Girdi", `${bas} → ${bit} (${dkYaz(dk)})`);
  panelYukle();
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
