export const landing = {
  "landing.page.title": "Folio: expedientes que se pueden verificar",
  "landing.skip": "Ir al contenido",
  "landing.nav.label": "Principal",
  "landing.nav.how": "Cómo funciona",
  "landing.nav.trace": "Trazabilidad",
  "landing.nav.security": "Seguridad",
  "landing.header.enter": "Entrar",
  "landing.header.request": "Solicitar acceso",
  "landing.header.pending": "Ir a Pendientes",
  "landing.home": "{name}, inicio",

  // Hero
  "landing.hero.title": "Sin filas, sin copias y sin «vuelva mañana».",
  "landing.hero.subtitle":
    "Defina cada trámite, reciba documentos de sus clientes sin que creen una cuenta y revise todo en un expediente que se puede verificar.",
  "landing.hero.primary": "Solicitar acceso",
  "landing.hero.secondary": "Ver un expediente de ejemplo",
  "landing.hero.demoLabel": "Expediente de ejemplo",
  "landing.hero.replay": "Repetir",
  "landing.hero.meta.folio": "Folio",
  "landing.hero.meta.party": "Titular",
  "landing.hero.meta.manager": "Gestor responsable",
  "landing.hero.meta.opened": "Abierto el",
  "landing.hero.next": "{step}, {who}.",
  "landing.hero.documents": "Documentos",
  "landing.hero.reviewing": "{name} está comparando los valores",
  "landing.hero.live.folio": "Se asignó el folio {folio}.",
  "landing.hero.live.arrived": "Llegó el documento «{doc}».",
  "landing.hero.live.conflict": "Los documentos no coinciden en «{field}».",
  "landing.hero.live.resolved": "{name} eligió el valor de {source}. Siguiente: {step}.",
  "landing.hero.note": "Los datos de este expediente son de ejemplo.",

  // Sandbox
  "landing.sandbox.title": "Pruébelo con su teléfono",
  "landing.sandbox.body":
    "Genere un código QR, ábralo con su teléfono y fotografíe cualquier documento: una identificación, un recibo. Aparecerá aquí en cuanto se envíe. La demostración expira en una hora y no conserva archivos.",
  "landing.sandbox.generate": "Generar código QR",
  "landing.sandbox.regenerate": "Generar otro código",
  "landing.sandbox.qrLabel": "Código QR para abrir la demostración en su teléfono",
  "landing.sandbox.scan": "Escanee el código con la cámara de su teléfono y fotografíe un documento.",
  "landing.sandbox.expires": "Expira en {n} min",
  "landing.sandbox.expiresSoon": "Expira en menos de 1 min",
  "landing.sandbox.eyebrow": "Expediente de demostración",
  "landing.sandbox.ficha": "Solicitud de demostración",
  "landing.sandbox.badge.idle": "Sin iniciar",
  "landing.sandbox.badge.waiting": "Esperando fotos",
  "landing.sandbox.badge.received": "Fotos recibidas",
  "landing.sandbox.badge.acuse": "Acuse emitido",
  "landing.sandbox.meta.photos": "Fotos recibidas",
  "landing.sandbox.meta.photosValue": "{n} de {max}",
  "landing.sandbox.meta.expires": "Vence a las",
  "landing.sandbox.meta.acuse": "Acuse de recibo",
  "landing.sandbox.meta.acusePending": "Pendiente",
  "landing.sandbox.waiting": "Esperando la primera foto. Cuando la tome, aparecerá aquí.",
  "landing.sandbox.idle": "Genere un código para abrir esta solicitud en su teléfono.",
  "landing.sandbox.photos": "Archivos recibidos",
  "landing.sandbox.photo.title": "Foto {n}",
  "landing.sandbox.photo.alt": "Foto {n} recibida",
  "landing.sandbox.photo.meta": "Recibida a las {time}, {kb} KB",
  "landing.sandbox.reading": "Lectura de demostración: la extracción con IA aún no está conectada.",
  "landing.sandbox.field.nombre": "Nombre",
  "landing.sandbox.field.curp": "CURP",
  "landing.sandbox.field.vigencia": "Vigencia",
  "landing.sandbox.acuse.title": "Acuse de recibo emitido",
  "landing.sandbox.acuse.verify": "Verificar acuse",
  "landing.sandbox.live.photo": "Llegó la foto {n}.",

  // How it works
  "landing.how.title": "Cómo funciona",
  "landing.how.1.title": "Defina el flujo",
  "landing.how.1.body":
    "Describa las etapas, los pasos y los documentos de cada trámite en el diseñador. Al publicar una versión, los expedientes nuevos la siguen.",
  "landing.how.2.title": "Invite a los participantes",
  "landing.how.2.body":
    "Sus clientes reciben un enlace por correo o WhatsApp, entregan sus documentos desde el teléfono y no crean una cuenta.",
  "landing.how.3.title": "Revise y cierre el expediente",
  "landing.how.3.body":
    "Cada documento se lee, se compara con los demás y queda a la vista de quien revisa. Al cerrar, el expediente produce una constancia que cualquiera puede verificar.",

  // Use cases
  "landing.cases.title": "Para cada tipo de trámite",
  "landing.cases.intro": "Cada flujo declara qué documentos pide, a quién y en qué paso.",
  "landing.cases.documents": "Documentos requeridos",
  "landing.cases.more": "¿Otro trámite? Se define en el diseñador de flujos, sin programar.",

  // Trace
  "landing.trace.title": "Trazabilidad completa",
  "landing.trace.body1":
    "Cada evento del expediente se guarda en la bitácora con una huella SHA-256 que incluye la huella del evento anterior. Los eventos forman una cadena: nadie cambia uno sin cambiar todo lo que sigue.",
  "landing.trace.body2":
    "Verificar recalcula las huellas desde el primer evento. Si una fila no coincide, la verificación se detiene en ese número. Pruébelo: altere un evento y verifique.",
  "landing.trace.tableLabel": "Extracto de la bitácora",
  "landing.trace.col.seq": "N.º",
  "landing.trace.col.date": "Fecha",
  "landing.trace.col.actor": "Actor",
  "landing.trace.col.event": "Evento",
  "landing.trace.col.hash": "Huella",
  "landing.trace.verify": "Verificar",
  "landing.trace.alter": "Alterar un evento",
  "landing.trace.alterHint": "Edite el texto del evento {n} y pulse Verificar.",
  "landing.trace.editLabel": "Texto del evento {n}",
  "landing.trace.ok": "Bitácora íntegra: {n} eventos verificados",
  "landing.trace.broken": "Bitácora alterada en el evento {n}",

  // Clients
  "landing.clients.title": "Sus clientes no necesitan cuenta",
  "landing.clients.body":
    "Reciben un enlace por correo o WhatsApp, abren su solicitud en el teléfono y entregan lo que falta: una foto de su identificación, un comprobante, una firma. Usted ve cada archivo llegar al expediente.",
  "landing.clients.phoneLabel": "Vista del portal en un teléfono",

  // Security
  "landing.security.title": "Seguridad y cumplimiento",
  "landing.security.1.title": "Bitácora encadenada",
  "landing.security.1.body": "Cada acción queda registrada con la huella del evento anterior. Una alteración se detecta en el número exacto del evento.",
  "landing.security.2.title": "Acceso por enlace con vigencia",
  "landing.security.2.body": "Los participantes entran con un enlace secreto que vence. No hay contraseñas que compartir ni cuentas que dar de alta.",
  "landing.security.3.title": "Archivos con huella SHA-256",
  "landing.security.3.body": "Cada archivo recibido se registra con su huella. Si el archivo cambia, la huella deja de coincidir.",
  "landing.security.4.title": "Roles y permisos",
  "landing.security.4.body": "Cada persona del equipo ve y hace lo que su rol permite, y los datos de una organización nunca se mezclan con los de otra.",

  // Final CTA and footer
  "landing.cta.title": "Abra su primer expediente antes de que se enfríe el café.",
  "landing.cta.body": "Solicite acceso, publique un flujo de ejemplo y reciba documentos hoy mismo.",
  "landing.footer.note": "Los expedientes, nombres y folios de esta página son de ejemplo.",
} as const;
