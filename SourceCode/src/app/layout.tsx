import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import type { Metadata } from "next";
import "./globals.css";
import { SavedResourcesProvider } from "@/lib/saved-resources";
import { themeInitScript } from "@/lib/theme";

export const metadata: Metadata = {
  title: "Resource Hub",
  description: "Coding Club Resource Hub",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning className="h-full antialiased">
      <head>
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static theme initialization script prevents flash before hydration
          dangerouslySetInnerHTML={{
            __html: themeInitScript,
          }}
        />
      </head>
      <body className="min-h-full flex flex-col">
        <SavedResourcesProvider>{children}</SavedResourcesProvider>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
