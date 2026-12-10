import { PackageIcon, PinIcon, WrenchIcon } from "../icons";

const perks = [
  { icon: PackageIcon, title: "Sifarişin harada olduğunu gör", text: "Hazırlanır, yoldadır, təhvil verildi: hər dəyişiklik hesabında." },
  { icon: WrenchIcon, title: "Təmir statusunu izlə", text: "Diaqnostikanın nəticəsi, qiymət və müddət ustadan birbaşa." },
  { icon: PinIcon, title: "Ünvanı bir dəfə yaz", text: "Saxlanmış ünvan və yaxın metro növbəti sifarişdə hazır olur." },
];

/** Why an account is worth it, beside the sign-in forms. Hidden on narrow screens. */
export function AuthAside() {
  return (
    <aside className="auth-aside" aria-label="Hesabın imkanları">
      <ul className="auth-aside__list">
        {perks.map(({ icon: Icon, title, text }) => (
          <li key={title}>
            <span className="auth-aside__icon"><Icon /></span>
            <span><strong>{title}</strong><span>{text}</span></span>
          </li>
        ))}
      </ul>
      <p className="auth-aside__note">Ödəniş həmişə təhvildə, nağd. Kart məlumatı soruşmuruq.</p>
    </aside>
  );
}
