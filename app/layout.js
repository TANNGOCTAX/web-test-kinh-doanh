import "./globals.css";

export const metadata = { title: "Web test (bản thử)", description: "Bản thử nghiệm tính năng" };
export const viewport = { colorScheme: "only light" };

export default function RootLayout({ children }) {
  return (
    <html lang="vi" translate="no" className="notranslate h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
