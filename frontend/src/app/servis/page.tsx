import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { WhatsAppIcon } from "@/components/icons";
import { getStoreSettings } from "@/lib/api/server";
import { whatsAppLink } from "@/lib/format";

export const metadata: Metadata = {
  title: "Kompüter təmiri",
  description: "Noutbuk və masaüstü kompüterlərin diaqnostikası, təmiri və hissə dəyişimi. Müraciəti saytdan aç, statusu hesabında izlə.",
};

const steps = [
  { title: "Müraciət aç", text: "Hesabında saxladığın kompüteri seç və ya model və hissələri yaz. Problemi öz sözlərinlə təsvir et." },
  { title: "Problemi dəqiqləşdir", text: "İstəsən AI köməkçi ilkin sualları verir və təhlükəsiz yoxlamalar təklif edir. Bu məcburi deyil." },
  { title: "Ustaya ötür", text: "“Ustaya yönləndir” düyməsi ilə müraciət servis komandasına keçir. Usta yazışmanı oxuyub səninlə əlaqə saxlayır." },
  { title: "Diaqnostika və təmir", text: "Usta cihazı yoxlayır, qiyməti və müddəti bildirir. Status hesabında yenilənir, ödəniş təhvildə nağd." },
];

const symptoms = {
  Noutbuk: ["Açılmır və ya özü sönür", "Çox qızır, ventilyator səs salır", "Ekranda görüntü yoxdur, xətlər var", "Klaviatura, şarj yuvası, batareya", "Windows açılmır və ya çox yavaşdır"],
  "Masaüstü": ["Açılmır, səs siqnalı verir", "Oyunda donur və ya yenidən başlayır", "Videokart görüntü vermir", "Hissə dəyişimi və yeniləmə", "Toz yığılıb, temperatur yüksəkdir"],
};

export default function ServicePage() {
  return (
    <div className="servis-landing">
      <section className="servis-hero" aria-labelledby="servis-title">
        <div className="shell servis-hero__inner">
          <h1 id="servis-title" className="servis-hero__title">Kompüter təmiri</h1>
          <p className="servis-hero__text">
            Noutbuk və masaüstü kompüterlərin diaqnostikası, təmiri və hissə dəyişimi. Müraciəti saytdan aç,
            usta ilə yazış, statusu hesabında izlə.
          </p>
          <div className="servis-hero__actions">
            <Link href="/servis/yeni" className="button button--signal">Təmirə müraciət et</Link>
            <Suspense fallback={null}>
              <WhatsAppButton />
            </Suspense>
          </div>
        </div>
      </section>

      <div className="shell servis-body">
        <section aria-labelledby="servis-steps">
          <h2 id="servis-steps" className="servis-h2">Necə işləyir</h2>
          <ol className="servis-steps">
            {steps.map((step) => (
              <li key={step.title}>
                <strong>{step.title}</strong>
                <span>{step.text}</span>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="servis-symptoms">
          <h2 id="servis-symptoms" className="servis-h2">Hansı problemlərlə gəlmək olar</h2>
          <div className="servis-symptoms">
            {Object.entries(symptoms).map(([kind, list]) => (
              <div key={kind} className="servis-symptoms__group">
                <h3>{kind}</h3>
                <ul>{list.map((item) => <li key={item}>{item}</li>)}</ul>
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="servis-facts" className="servis-facts-wrap">
          <h2 id="servis-facts" className="servis-h2">Bilməli olduqların</h2>
          <dl className="servis-facts">
            <div><dt>Qiymət</dt><dd>Usta diaqnostikadan sonra qiyməti və müddəti bildirir.</dd></div>
            <div><dt>Ödəniş</dt><dd>Cihazı təhvil alanda nağd ödəyirsən.</dd></div>
            <div><dt>AI köməkçi</dt><dd>Yalnız ilkin sualları verir və təhlükəsiz yoxlamalar təklif edir. Diaqnozu usta qoyur. Söhbətə başlamazdan əvvəl razılığını soruşuruq.</dd></div>
            <div><dt>Status</dt><dd>Müraciət, yazışma və status <Link href="/hesab/servis" className="text-link">Hesabım</Link> bölməsində görünür.</dd></div>
          </dl>
          <Link href="/servis/yeni" className="button button--navy">Təmirə müraciət et</Link>
        </section>
      </div>
    </div>
  );
}

async function WhatsAppButton() {
  const settings = await getStoreSettings();
  const link = whatsAppLink(settings.ok ? settings.data.whatsAppNumber : null, "Salam, kompüter təmiri barədə yazıram.");
  if (!link) return null;
  return (
    <a href={link} className="button button--whatsapp" target="_blank" rel="noopener noreferrer">
      <WhatsAppIcon /> WhatsApp-da yaz
    </a>
  );
}
