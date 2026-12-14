"use client";

import Link from "next/link";
import { useAuth } from "./AuthProvider";

export default function HeaderUser() {
  const { user, loading } = useAuth();
  if (loading) return <span className="topbar__user">Kirish tekshirilmoqda…</span>;
  if (!user) return <span className="topbar__user">Telegram orqali kiring</span>;
  return (
    <Link href="/profile" className="topbar__user">
      {user.photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={user.photoUrl}
          alt=""
          width="26"
          height="26"
          style={{ borderRadius: "50%", verticalAlign: "middle", marginRight: 6 }}
        />
      ) : null}
      {user.firstName || user.username || "Foydalanuvchi"}
      {user.role === "admin" ? " · Admin" : ""}
    </Link>
  );
}
