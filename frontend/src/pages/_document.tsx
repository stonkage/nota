import { Html, Head, Main, NextScript } from "next/document";

export default function Document() {
  return (
    <Html lang="en">
      <Head>
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
        {/* PWA primary meta */}
        <meta name="application-name" content="Nota" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="Nota" />
        <meta name="description" content="Nota — beautiful notes and lists" />
        <meta name="format-detection" content="telephone=no" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="msapplication-TileColor" content="#fbbc04" />
        <meta name="msapplication-tap-highlight" content="no" />
        <meta name="theme-color" content="#fbbc04" />

        {/* Manifest */}
        <link rel="manifest" href="/manifest.json" />

        {/* Favicon / Apple touch icons */}
        <link rel="apple-touch-icon" href="/icons/icon-192x192.png" />
        <link rel="apple-touch-icon" sizes="192x192" href="/icons/icon-192x192.png" />
        <link rel="apple-touch-icon" sizes="512x512" href="/icons/icon-512x512.png" />
        <link rel="shortcut icon" type="image/png" href="/favicon.png" />

        {/* Open Graph */}
        <meta property="og:type" content="website" />
        <meta property="og:title" content="Nota" />
        <meta property="og:description" content="Nota — beautiful notes and lists" />
        <meta property="og:site_name" content="Nota" />
        <meta property="og:url" content="https://notes.homenook.xyz" />

        {/* Pacifico font for branding */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Pacifico&display=swap" rel="stylesheet" />
      </Head>
      <body>
        {/* Apply saved theme before paint to avoid flash */}
        <script dangerouslySetInnerHTML={{ __html: `(function(){var t=localStorage.getItem('theme');if(t)document.documentElement.setAttribute('data-theme',t);})()` }} />
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
