import { Inter } from "next/font/google";
import "./admin.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-admin" });

export const metadata = {
  title: "WITA Admin",
  robots: { index: false, follow: false }
};

export default function AdminLayout({ children }) {
  return <div className={`adm-root ${inter.variable}`}>{children}</div>;
}
