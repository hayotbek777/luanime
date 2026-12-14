import Link from "next/link";

export default function NotFound() {
  return (
    <div className="state-block">
      <div className="state-block__icon" aria-hidden="true">🧭</div>
      <h3>Sahifa topilmadi</h3>
      <p>Kechirasiz, bu manzil mavjud emas yoki anime o'chirilgan bo'lishi mumkin.</p>
      <Link href="/" className="btn btn--primary">
        Bosh sahifaga qaytish
      </Link>
    </div>
  );
}
