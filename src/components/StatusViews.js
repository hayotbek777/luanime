"use client";

export function LoadingGrid({ count = 8 }) {
  return (
    <div className="anime-grid" aria-busy="true" aria-label="Yuklanmoqda">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="skeleton-card">
          <div className="skeleton skeleton--poster" />
          <div className="skeleton skeleton--line" />
          <div className="skeleton skeleton--line skeleton--short" />
        </div>
      ))}
    </div>
  );
}

export function LoadingBlock({ text = "Yuklanmoqda..." }) {
  return (
    <div className="state-block" role="status">
      <div className="spinner" aria-hidden="true" />
      <p>{text}</p>
    </div>
  );
}

export function ErrorBlock({ message, onRetry }) {
  return (
    <div className="state-block state-block--error" role="alert">
      <div className="state-block__icon" aria-hidden="true">⚠️</div>
      <p>{message || "Xatolik yuz berdi. Qayta urining."}</p>
      {onRetry ? (
        <button type="button" className="btn btn--primary" onClick={onRetry}>
          Qayta urinish
        </button>
      ) : null}
    </div>
  );
}

export function EmptyBlock({ title, text, action }) {
  return (
    <div className="state-block">
      <div className="state-block__icon" aria-hidden="true">🎬</div>
      <h3>{title}</h3>
      {text ? <p>{text}</p> : null}
      {action}
    </div>
  );
}

export function TelegramRequired({ text }) {
  return (
    <div className="state-block">
      <div className="state-block__icon" aria-hidden="true">📱</div>
      <h3>Telegram orqali kiring</h3>
      <p>
        {text ||
          "Bu funksiya faqat Telegram ilovasidagi LUA ANIME orqali ishlaydi. Botni ochib, menyu tugmasini bosing."}
      </p>
    </div>
  );
}
