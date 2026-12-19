"use client";

import { createClient } from "@/utils/supabase/client";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { LuLogOut } from "react-icons/lu";

export function SignOutButton({ className }: { className?: string }) {
  const t = useTranslations("Navbar");
  const supabase = createClient();
  const router = useRouter();

  const handleSignOut = async () => {
    try {
      // "local": sign out this browser only. The default ("global") revokes every
      // session of the account, which signed people out of the mobile app and
      // froze a game-night TV running on another device (2026-12-19).
      await supabase.auth.signOut({ scope: "local" });
      router.push("/");
    } catch (error) {
      toast.error("Klaida atsijungiant.");
    }
  };
  return (
    <button className={className} onClick={handleSignOut}>
      <LuLogOut />
      {t("signOut")}
    </button>
  );
}
