/** O admin compartilha o index.html do app: sem o manifest o Chrome não oferece instalar admin.fincla.com. */
export function stripInstallability(doc = document) {
  doc.querySelectorAll('link[rel="manifest"], meta[name="apple-mobile-web-app-capable"], meta[name="mobile-web-app-capable"]').forEach((el) => el.remove());
}
