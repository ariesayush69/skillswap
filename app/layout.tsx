import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ROLL_NUMBER, STUDENT_NAME } from "@/lib/config";
import "./globals.css";

export const metadata: Metadata = {
  title: "SkillSwap — Peer Skill Exchange & Time-Credit Platform",
  description:
    "Students teach what they know, learn what they need, and pay each other in time credits instead of money. Built by " +
    STUDENT_NAME +
    " (Roll Number: " +
    ROLL_NUMBER +
    ").",
  keywords: ["SkillSwap", "peer learning", "time credits", "skill exchange"],
  openGraph: {
    title: "SkillSwap — Peer Skill Exchange & Time-Credit Platform",
    description:
      "A peer skill-exchange platform where every credit is tracked in a reconciling ledger.",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        {/* Theme init before paint: light by default, dark only if saved. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{if(localStorage.getItem('skillswap-theme')==='dark')document.documentElement.classList.add('dark')}catch(e){}",
          }}
        />
        {children}
      </body>
    </html>
  );
}
