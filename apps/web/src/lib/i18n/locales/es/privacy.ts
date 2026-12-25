import type enPrivacy from '../en/privacy';

// Spanish dictionary, privacy area: the `/privacy` page (what the app stores, Sentry, PostHog).
// Typed against `en/privacy.ts`, so a missing or extra key fails `tsc --noEmit`. Merged by `./index.ts`.
const privacy: Record<keyof typeof enPrivacy, string> = {
  'privacy.title': 'Privacidad',
  'privacy.intro': 'Qué guarda Coin Companion sobre ti y qué envía a otros servicios.',
  'privacy.storedHeading': 'Qué guarda la app',
  'privacy.storedBody':
    'El email de tu cuenta, un hash de tu contraseña si creaste una, el id de tu cuenta de Google si inicias sesión con Google, las colecciones que creas y las monedas que marcas como tuyas con su grado, y los ejemplares, precios y notas privadas que guardas para ellas. Si informas de un error en los datos de una moneda, guardamos el informe (su categoría, tu nota, el enlace y el valor sugerido) con tu cuenta; solo tú y los editores del catálogo lo veis, y se borra con tu cuenta. Nada más.',
  'privacy.savedListsBody':
    'Las listas de faltantes que abres se guardan en tu dispositivo y se eliminan al cerrar sesión.',
  'privacy.googleHeading': 'Iniciar sesión con Google',
  'privacy.googleBody':
    'Si inicias sesión con Google, Google nos comparte tu nombre, tu correo y el id de tu cuenta de Google. Solo guardamos el correo y el id de la cuenta.',
  'privacy.errorsHeading': 'Informes de errores',
  'privacy.errorsBody':
    'Cuando algo falla, se envía un informe de error a Sentry. No incluye tu email, tu dirección IP, cookies, el contenido de formularios ni la parte de consulta de las direcciones. Algunas visitas también envían una grabación del diseño de la página con todo el texto, los campos y las imágenes ocultos.',
  'privacy.analyticsHeading': 'Recuento de visitas',
  'privacy.analyticsBody':
    'PostHog cuenta visitas y algunas acciones (registrarse, crear o copiar una colección, marcar monedas como tuyas, imprimir o descargar una lista de búsqueda, búsquedas en el catálogo sin resultados, y el envío de un informe de datos, solo con su categoría, y abrir tu página de estadísticas, sin ninguno de sus números). De una búsqueda en el catálogo sin resultados solo recibe los filtros y el texto buscado, recortado a 40 caracteres. No usa cookies, no guarda nada en tu navegador y nunca recibe tu email, el id de tu cuenta ni los nombres de tus colecciones.',
};

export default privacy;
