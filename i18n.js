/* Licht Kreis — Shared i18n (en, es-419, de, ja) */
(() => {
  const LANG_KEY = 'lk-lang';
  const SUPPORTED = ['en', 'es-419', 'de', 'ja'];
  const LABELS = {
    en: 'EN',
    'es-419': 'ES',
    de: 'DE',
    ja: 'JA',
  };

  const DICT = {
    en: {
      // Meta / shared
      'meta.home.title': 'Licht Kreis — Beyond the Veil',
      'meta.home.desc': 'Licht Kreis — a quiet network beyond the veil of the Hollow Night.',
      'meta.archive.title': 'Intelligence Archive — Licht Kreis',
      'meta.archive.desc': 'Intelligence Archive — RSS transmission reader for Licht Kreis tracking Ananta, Burn Nor Blaze, Miresi, MyriaSands, Neverness to Everness, Rewinding Cadence, and Silver Palace.',
      'lang.aria': 'Language',
      'ui.appearance': 'Appearance',
      'ui.theme': 'Theme',
      'ui.effect': 'Tile animation',
      'ui.slide': 'Slide',
      'ui.turnstile': 'Turnstile',
      'ui.classic': 'Classic',
      'ui.pause': 'Pause motion',
      'ui.play': 'Resume motion',
      'ui.reduce': 'Motion is reduced by your device settings.',
      'ui.live': 'Live tiles',
      'ui.latest': 'Latest transmission',
      'ui.channels': '{count} channels',
      'ui.code': 'Source code',

      // Landing page navigation
      'nav.aria': 'Main navigation',
      'nav.circle': 'The Circle',
      'nav.operatives': 'Operatives',
      'nav.work': "The Circle's Work",
      'nav.archive': 'Intelligence Archive',
      'nav.orgArchive': 'ORGANIZATION ARCHIVE',

      // Hero
      'hero.eyebrow': 'A SIGNAL BEYOND THE VEIL',
      'hero.title': 'Beyond the veil<br>of the <em>Hollow Night.</em>',
      'hero.desc': 'A quiet point of passage between identities, creations and distant outposts. Not every signal is meant for everyone.',
      'hero.discover': 'ENTER THE CIRCLE',
      'hero.markAria': 'Licht Kreis logo',
      'hero.capTop': 'LICHT KREIS · THE INNER CIRCLE',
      'hero.capBottom': 'ORDER WITHIN THE UNSEEN',
      'hero.metaLeft': 'OBSERVING THE HOLLOW NIGHT',
      'hero.metaRight': 'MEXICO',

      // Identities
      'id.eyebrow': 'REGISTERED SIGNALS · RESTRICTED INDEX',
      'id.title': 'Two identities.<br><em>One circle.</em>',
      'id.note': 'Two distinct signatures have been recorded. Follow either trail to the places where each leaves its mark.',
      'id.d1.sub': 'Primary designation · Public transmissions',
      'id.d1.foot': 'PRIMARY DESIGNATION',
      'id.d2.sub': 'Secondary designation · Otherworldly pursuits',
      'id.d2.foot': 'SECONDARY DESIGNATION',

      // Elsewhere
      'else.eyebrow': 'BEYOND THE KNOWN RECORD',
      'else.title': 'The archive<br><em>remains open.</em>',
      'else.desc': 'The circle extends beyond its registered identities. Here, experiments are preserved, tools are forged, and fragments of work are left in the open for those who know where to look.',
      'else.cta': 'Enter the organization archive',

      // Footer
      'footer.motto': 'THE NIGHT IS NEVER WITHOUT WITNESSES.',

      // Archive header / hero
      'arch.return': 'LICHT KREIS / RETURN',
      'arch.division': 'INTELLIGENCE DIVISION',
      'arch.eyebrow': 'RESTRICTED INDEX · PUBLIC TRANSMISSIONS',
      'arch.title': 'Incoming transmissions.',
      'arch.subtitle': 'Signals gathered beyond the veil of the Hollow Night.',

      // Archive toolbar / discovery
      'arch.channelsAria': 'Channels',
      'arch.searchPlaceholder': 'Search transmissions (/)',
      'arch.searchAria': 'Search transmissions',
      'arch.viewAria': 'Gallery layout',
      'arch.view.masonry': 'Masonry',
      'arch.view.square': 'Square',
      'arch.sortAria': 'Sort',
      'arch.sort.new': 'Newest first',
      'arch.sort.old': 'Oldest first',
      'arch.mediaFilterAria': 'Media filter',
      'arch.type.all': 'All',
      'arch.type.image': 'Images',
      'arch.type.video': 'Videos',
      'arch.type.poll': 'Polls',
      'arch.type.text': 'Text',
      'arch.saved': 'Saved',
      'arch.save': 'Save',
      'arch.unread': 'Unread',
      'arch.read': 'Read',
      'arch.unreadCount': 'Unread · {count}',
      'arch.markAllRead': 'Mark all read',
      'arch.refresh': 'Refresh',
      'arch.alerts': 'Alerts',
      'arch.alertsOn': 'Alerts on',
      'arch.alertsBlocked': 'Alerts blocked',
      'arch.alertsTitle': 'Get notified when new transmissions arrive while this tab is open.',
      'arch.alertsOnTitle': 'Checking for new transmissions every 5 minutes.',
      'arch.alertsBlockedTitle': 'Browser notifications are blocked for this site. Enable them in browser settings.',
      'arch.health': 'Archive health',
      'arch.activity': 'Archive activity',
      'arch.loadMore': 'Load more transmissions',
      'arch.loadHistory': 'Load older archive',
      'arch.loadHistoryMonth': 'Load {month} archive ({count})',
      'arch.allChannel': 'All',

      // Dialogs
      'dlg.close': 'Close',
      'dlg.prev': 'Previous',
      'dlg.next': 'Next',
      'dlg.mediaViewer': 'Media viewer',
      'dlg.fullscreen': 'Fullscreen',
      'dlg.exitFullscreen': 'Exit fullscreen',
      'dlg.exportState': 'Export state JSON',
      'dlg.importState': 'Import state JSON',
      'dlg.shareTitle': 'Share transmission',
      'dlg.transmission': 'Transmission',
      'dlg.quoted': 'Quoted transmission',
      'dlg.original': 'Original',
      'dlg.share': 'Share',
      'dlg.copy': 'Copy',
      'dlg.pollResults': 'Poll results',
      'dlg.articleSource': 'ARTICLE · OPEN SOURCE ↗',
      'dlg.openVideoSource': 'Open video source ↗',
      'dlg.loadingVideo': 'Loading video…',
      'dlg.videoUnavailable': '{msg} — try the source or original post.',
      'dlg.pip': 'Picture in picture',
      'dlg.pipUnavailable': 'Picture-in-picture unavailable for this video.',
      'dlg.videoPlaceholder': '▶ Video transmission',
      'dlg.mediaCount': '{count} media',
      'dlg.toggleBookmark': 'Toggle bookmark',
      'dlg.openFrom': 'Open transmission from {channel}',
      'dlg.openMedia': 'Open {type} {index}',
      'dlg.viewAttachment': 'View attachment {index}',
      'dlg.typeVideo': 'video',
      'dlg.typeImage': 'image',

      // Share messages
      'share.linkAria': '{label} link',
      'share.copied': '{label} link copied.',
      'share.manual': 'Select and copy the link manually.',
      'share.none': 'No shareable post identifier available.',

      // Status / gallery messages
      'status.retrieving': 'Retrieving archive…',
      'status.snapshotErr': 'Unable to retrieve snapshot. {msg}',
      'status.shardErr': 'Unable to load {month}: {msg}',
      'status.transmissions': '{count} transmissions',
      'status.transmissionsTotal': '{count} transmissions / {total} total',
      'status.showing': 'Showing {count}',
      'status.updated': 'Updated {date}',
      'status.empty': 'No matching transmissions.',

      // Notifications / toasts
      'toast.dismiss': 'Dismiss notification',
      'toast.load': 'Load',
      'toast.newOne': 'New transmission from {channel}',
      'toast.newMany': '{count} new transmissions available',
      'toast.newBatchTitle': '{count} new transmissions',
      'toast.newBatchBody': 'New posts added to the archive.',
      'toast.newPostBody': 'New transmission received.',
      'toast.paused': 'Alerts paused.',
      'toast.blocked': 'Browser notifications are blocked. Allow them in site settings to enable alerts.',
      'toast.declined': 'Notification permission declined. In-page alerts remain off.',
      'toast.enabled': 'Alerts enabled — checking every 5 minutes.',

      // Activity dialog
      'act.personal': 'Personal activity',
      'act.visits': 'Page loads',
      'act.opens': 'Post opens',
      'act.distinct': 'Distinct posts opened',
      'act.readIn': 'Read in archive',
      'act.unreadIn': 'Unread in archive',
      'act.savedIn': 'Saved in archive',
      'act.progress': 'Reading progress',
      'act.allTransmissions': 'All transmissions',
      'act.byChannel': 'By channel',
      'act.byType': 'By content type',
      'act.readRatio': '{read} / {total} read',
      'act.rowMeta': '{unread} unread · {saved} saved · {pct}% read',
      'act.progressAria': '{label} reading progress',
      'act.note': 'Content types may overlap. Reading progress reflects loaded posts.',
      'act.exported': 'State exported.',
      'act.imported': 'Imported {saved} saved and {read} read IDs.',
      'act.importErr': 'Import failed: {msg}',
      'act.invalidBackup': 'Invalid backup format',

      // Health dialog
      'hlth.lastUpdate': 'Last archive update',
      'hlth.lastRss': 'Last RSS success',
      'hlth.lastEnrich': 'Last enrichment attempt',
      'hlth.loaded': 'Loaded transmissions',
      'hlth.total': 'Total archived transmissions',
      'hlth.enriched': 'Enriched',
      'hlth.videos': 'Video URLs',
      'hlth.pendingThumbs': 'Pending video previews',
      'hlth.errors': 'RSS errors',
      'hlth.none': 'None',
      'hlth.unknown': 'Unknown',
      'hlth.available': 'Available',
      'hlth.unavailable': 'Unavailable — cached posts retained',
      'hlth.lastSuccess': 'Last success: {date}',
      'hlth.lastProvider': 'Last successful provider: {provider}',
    },

    'es-419': {
      'meta.home.title': 'Licht Kreis — Más allá del velo',
      'meta.home.desc': 'Licht Kreis — una red discreta más allá del velo de la Noche Hueca.',
      'meta.archive.title': 'Archivo de Inteligencia — Licht Kreis',
      'meta.archive.desc': 'Archivo de Inteligencia — lector RSS de transmisiones para Licht Kreis que sigue a Ananta, Burn Nor Blaze, Miresi, MyriaSands, Neverness to Everness, Rewinding Cadence y Silver Palace.',
      'lang.aria': 'Idioma',
      'ui.appearance': 'Apariencia',
      'ui.theme': 'Tema',
      'ui.effect': 'Animación de mosaicos',
      'ui.slide': 'Deslizar',
      'ui.turnstile': 'Girar',
      'ui.classic': 'Clásico',
      'ui.pause': 'Pausar movimiento',
      'ui.play': 'Reanudar movimiento',
      'ui.reduce': 'Tu dispositivo tiene activada la reducción de movimiento.',
      'ui.live': 'Mosaicos dinámicos',
      'ui.latest': 'Última transmisión',
      'ui.channels': '{count} canales',
      'ui.code': 'Código fuente',

      'nav.aria': 'Navegación principal',
      'nav.circle': 'El Círculo',
      'nav.operatives': 'Operativos',
      'nav.work': 'Obra del Círculo',
      'nav.archive': 'Archivo de Inteligencia',
      'nav.orgArchive': 'ARCHIVO DE LA ORGANIZACIÓN',

      'hero.eyebrow': 'UNA SEÑAL MÁS ALLÁ DEL VELO',
      'hero.title': 'Más allá del velo<br>de la <em>Noche Hueca.</em>',
      'hero.desc': 'Un punto de paso silencioso entre identidades, creaciones y puestos lejanos. No toda señal es para todos.',
      'hero.discover': 'ENTRAR AL CÍRCULO',
      'hero.markAria': 'Logotipo de Licht Kreis',
      'hero.capTop': 'LICHT KREIS · EL CÍRCULO INTERNO',
      'hero.capBottom': 'ORDEN DENTRO DE LO OCULTO',
      'hero.metaLeft': 'OBSERVANDO LA NOCHE HUECA',
      'hero.metaRight': 'MÉXICO',

      'id.eyebrow': 'SEÑALES REGISTRADAS · ÍNDICE RESTRINGIDO',
      'id.title': 'Dos identidades.<br><em>Un círculo.</em>',
      'id.note': 'Se han registrado dos firmas distintas. Sigue cualquiera de los rastros hacia los lugares donde cada una deja su huella.',
      'id.d1.sub': 'Designación principal · Transmisiones públicas',
      'id.d1.foot': 'DESIGNACIÓN PRINCIPAL',
      'id.d2.sub': 'Designación secundaria · Búsquedas de otros mundos',
      'id.d2.foot': 'DESIGNACIÓN SECUNDARIA',

      'else.eyebrow': 'MÁS ALLÁ DEL REGISTRO CONOCIDO',
      'else.title': 'El archivo<br><em>permanece abierto.</em>',
      'else.desc': 'El círculo se extiende más allá de sus identidades registradas. Aquí se preservan experimentos, se forjan herramientas y quedan fragmentos de trabajo abiertos para quienes saben dónde buscar.',
      'else.cta': 'Entrar al archivo de la organización',

      'footer.motto': 'LA NOCHE NUNCA CARECE DE TESTIGOS.',

      'arch.return': 'LICHT KREIS / VOLVER',
      'arch.division': 'DIVISIÓN DE INTELIGENCIA',
      'arch.eyebrow': 'ÍNDICE RESTRINGIDO · TRANSMISIONES PÚBLICAS',
      'arch.title': 'Transmisiones entrantes.',
      'arch.subtitle': 'Señales recopiladas más allá del velo de la Noche Hueca.',

      'arch.channelsAria': 'Canales',
      'arch.searchPlaceholder': 'Buscar transmisiones (/)',
      'arch.searchAria': 'Buscar transmisiones',
      'arch.viewAria': 'Diseño de galería',
      'arch.view.masonry': 'Mosaico',
      'arch.view.square': 'Cuadrado',
      'arch.sortAria': 'Ordenar',
      'arch.sort.new': 'Más recientes',
      'arch.sort.old': 'Más antiguas',
      'arch.mediaFilterAria': 'Filtro de medios',
      'arch.type.all': 'Todo',
      'arch.type.image': 'Imágenes',
      'arch.type.video': 'Videos',
      'arch.type.poll': 'Encuestas',
      'arch.type.text': 'Texto',
      'arch.saved': 'Guardados',
      'arch.save': 'Guardar',
      'arch.unread': 'Sin leer',
      'arch.read': 'Leído',
      'arch.unreadCount': 'Sin leer · {count}',
      'arch.markAllRead': 'Marcar todo leído',
      'arch.refresh': 'Actualizar',
      'arch.alerts': 'Alertas',
      'arch.alertsOn': 'Alertas activas',
      'arch.alertsBlocked': 'Alertas bloqueadas',
      'arch.alertsTitle': 'Recibe notificaciones cuando lleguen nuevas transmisiones con esta pestaña abierta.',
      'arch.alertsOnTitle': 'Buscando nuevas transmisiones cada 5 minutos.',
      'arch.alertsBlockedTitle': 'Las notificaciones están bloqueadas para este sitio. Actívalas en la configuración del navegador.',
      'arch.health': 'Estado del archivo',
      'arch.activity': 'Actividad del archivo',
      'arch.loadMore': 'Cargar más transmisiones',
      'arch.loadHistory': 'Cargar archivo anterior',
      'arch.loadHistoryMonth': 'Cargar archivo de {month} ({count})',
      'arch.allChannel': 'Todo',

      'dlg.close': 'Cerrar',
      'dlg.prev': 'Anterior',
      'dlg.next': 'Siguiente',
      'dlg.mediaViewer': 'Visor de medios',
      'dlg.fullscreen': 'Pantalla completa',
      'dlg.exitFullscreen': 'Salir de pantalla completa',
      'dlg.exportState': 'Exportar estado JSON',
      'dlg.importState': 'Importar estado JSON',
      'dlg.shareTitle': 'Compartir transmisión',
      'dlg.transmission': 'Transmisión',
      'dlg.quoted': 'Transmisión citada',
      'dlg.original': 'Original',
      'dlg.share': 'Compartir',
      'dlg.copy': 'Copiar',
      'dlg.pollResults': 'Resultados de la encuesta',
      'dlg.articleSource': 'ARTÍCULO · ABRIR FUENTE ↗',
      'dlg.openVideoSource': 'Abrir fuente del video ↗',
      'dlg.loadingVideo': 'Cargando video…',
      'dlg.videoUnavailable': '{msg} — prueba con la fuente o la publicación original.',
      'dlg.pip': 'Imagen en imagen',
      'dlg.pipUnavailable': 'Imagen en imagen no disponible para este video.',
      'dlg.videoPlaceholder': '▶ Transmisión de video',
      'dlg.mediaCount': '{count} medios',
      'dlg.toggleBookmark': 'Alternar marcador',
      'dlg.openFrom': 'Abrir transmisión de {channel}',
      'dlg.openMedia': 'Abrir {type} {index}',
      'dlg.viewAttachment': 'Ver archivo adjunto {index}',
      'dlg.typeVideo': 'video',
      'dlg.typeImage': 'imagen',

      'share.linkAria': 'Enlace de {label}',
      'share.copied': 'Enlace de {label} copiado.',
      'share.manual': 'Selecciona y copia el enlace manualmente.',
      'share.none': 'No hay un identificador compartible disponible.',

      'status.retrieving': 'Recuperando archivo…',
      'status.snapshotErr': 'No se pudo recuperar el archivo. {msg}',
      'status.shardErr': 'No se pudo cargar {month}: {msg}',
      'status.transmissions': '{count} transmisiones',
      'status.transmissionsTotal': '{count} transmisiones / {total} en total',
      'status.showing': 'Mostrando {count}',
      'status.updated': 'Actualizado {date}',
      'status.empty': 'No hay transmisiones que coincidan.',

      'toast.dismiss': 'Cerrar notificación',
      'toast.load': 'Cargar',
      'toast.newOne': 'Nueva transmisión de {channel}',
      'toast.newMany': '{count} nuevas transmisiones disponibles',
      'toast.newBatchTitle': '{count} nuevas transmisiones',
      'toast.newBatchBody': 'Se agregaron nuevas publicaciones al archivo.',
      'toast.newPostBody': 'Nueva transmisión recibida.',
      'toast.paused': 'Alertas pausadas.',
      'toast.blocked': 'Las notificaciones están bloqueadas. Permítelas en la configuración del sitio para activarlas.',
      'toast.declined': 'Permiso de notificaciones denegado. Las alertas siguen desactivadas.',
      'toast.enabled': 'Alertas activadas — revisando cada 5 minutos.',

      'act.personal': 'Actividad personal',
      'act.visits': 'Cargas de página',
      'act.opens': 'Aperturas de publicaciones',
      'act.distinct': 'Publicaciones distintas abiertas',
      'act.readIn': 'Leídas en el archivo',
      'act.unreadIn': 'Sin leer en el archivo',
      'act.savedIn': 'Guardadas en el archivo',
      'act.progress': 'Progreso de lectura',
      'act.allTransmissions': 'Todas las transmisiones',
      'act.byChannel': 'Por canal',
      'act.byType': 'Por tipo de contenido',
      'act.readRatio': '{read} / {total} leídas',
      'act.rowMeta': '{unread} sin leer · {saved} guardadas · {pct}% leído',
      'act.progressAria': 'Progreso de lectura de {label}',
      'act.note': 'Los tipos de contenido pueden superponerse. El progreso refleja las publicaciones cargadas.',
      'act.exported': 'Estado exportado.',
      'act.imported': 'Se importaron {saved} guardados y {read} leídos.',
      'act.importErr': 'Error al importar: {msg}',
      'act.invalidBackup': 'Formato de respaldo inválido',

      'hlth.lastUpdate': 'Última actualización del archivo',
      'hlth.lastRss': 'Último éxito de RSS',
      'hlth.lastEnrich': 'Último intento de enriquecimiento',
      'hlth.loaded': 'Transmisiones cargadas',
      'hlth.total': 'Total de transmisiones archivadas',
      'hlth.enriched': 'Enriquecidas',
      'hlth.videos': 'URLs de video',
      'hlth.pendingThumbs': 'Vistas previas de video pendientes',
      'hlth.errors': 'Errores de RSS',
      'hlth.none': 'Ninguno',
      'hlth.unknown': 'Desconocido',
      'hlth.available': 'Disponible',
      'hlth.unavailable': 'No disponible — se conservan las publicaciones en caché',
      'hlth.lastSuccess': 'Último éxito: {date}',
      'hlth.lastProvider': 'Último proveedor exitoso: {provider}',
    },

    de: {
      'meta.home.title': 'Licht Kreis — Jenseits des Schleiers',
      'meta.home.desc': 'Licht Kreis — ein ruhiges Netzwerk jenseits des Schleiers der Hohlen Nacht.',
      'meta.archive.title': 'Nachrichtenarchiv — Licht Kreis',
      'meta.archive.desc': 'Nachrichtenarchiv — RSS-Übertragungsreader für Licht Kreis mit Ananta, Burn Nor Blaze, Miresi, MyriaSands, Neverness to Everness, Rewinding Cadence und Silver Palace.',
      'lang.aria': 'Sprache',
      'ui.appearance': 'Darstellung',
      'ui.theme': 'Design',
      'ui.effect': 'Kachelanimation',
      'ui.slide': 'Schieben',
      'ui.turnstile': 'Drehen',
      'ui.classic': 'Klassisch',
      'ui.pause': 'Bewegung anhalten',
      'ui.play': 'Bewegung fortsetzen',
      'ui.reduce': 'Dein Gerät reduziert Bewegungen.',
      'ui.live': 'Live-Kacheln',
      'ui.latest': 'Letzte Übertragung',
      'ui.channels': '{count} Kanäle',
      'ui.code': 'Quellcode',

      'nav.aria': 'Hauptnavigation',
      'nav.circle': 'Der Kreis',
      'nav.operatives': 'Akteure',
      'nav.work': 'Werk des Kreises',
      'nav.archive': 'Nachrichtenarchiv',
      'nav.orgArchive': 'ORGANISATIONSARCHIV',

      'hero.eyebrow': 'EIN SIGNAL JENSEITS DES SCHLEIERS',
      'hero.title': 'Jenseits des Schleiers<br>der <em>Hohlen Nacht.</em>',
      'hero.desc': 'Ein stiller Durchgang zwischen Identitäten, Werken und fernen Außenposten. Nicht jedes Signal ist für jeden bestimmt.',
      'hero.discover': 'DEN KREIS BETRETEN',
      'hero.markAria': 'Licht-Kreis-Logo',
      'hero.capTop': 'LICHT KREIS · DER INNERE KREIS',
      'hero.capBottom': 'ORDNUNG IM VERBORGENEN',
      'hero.metaLeft': 'BEOBACHTUNG DER HOHLEN NACHT',
      'hero.metaRight': 'MEXIKO',

      'id.eyebrow': 'REGISTRIERTE SIGNALE · EINGESCHRÄNKTER INDEX',
      'id.title': 'Zwei Identitäten.<br><em>Ein Kreis.</em>',
      'id.note': 'Zwei unterschiedliche Signaturen wurden erfasst. Folge einer der Spuren zu den Orten, an denen sie ihre Zeichen hinterlassen.',
      'id.d1.sub': 'Primäre Kennung · Öffentliche Übertragungen',
      'id.d1.foot': 'PRIMÄRE KENNUNG',
      'id.d2.sub': 'Sekundäre Kennung · Andere Welten',
      'id.d2.foot': 'SEKUNDÄRE KENNUNG',

      'else.eyebrow': 'JENSEITS DER BEKANNTEN AUFZEICHNUNG',
      'else.title': 'Das Archiv<br><em>bleibt offen.</em>',
      'else.desc': 'Der Kreis reicht über seine registrierten Identitäten hinaus. Hier werden Experimente bewahrt, Werkzeuge geschmiedet und Arbeitsfragmente offen hinterlegt.',
      'else.cta': 'Organisationsarchiv öffnen',

      'footer.motto': 'DIE NACHT IST NIEMALS OHNE ZEUGEN.',

      'arch.return': 'LICHT KREIS / ZURÜCK',
      'arch.division': 'AUFKLÄRUNGSABTEILUNG',
      'arch.eyebrow': 'EINGESCHRÄNKTER INDEX · ÖFFENTLICHE ÜBERTRAGUNGEN',
      'arch.title': 'Eingehende Übertragungen.',
      'arch.subtitle': 'Signale jenseits des Schleiers der Hohlen Nacht.',

      'arch.channelsAria': 'Kanäle',
      'arch.searchPlaceholder': 'Übertragungen suchen (/)',
      'arch.searchAria': 'Übertragungen suchen',
      'arch.viewAria': 'Galerielayout',
      'arch.view.masonry': 'Masonry',
      'arch.view.square': 'Quadrat',
      'arch.sortAria': 'Sortierung',
      'arch.sort.new': 'Neueste zuerst',
      'arch.sort.old': 'Älteste zuerst',
      'arch.mediaFilterAria': 'Medienfilter',
      'arch.type.all': 'Alle',
      'arch.type.image': 'Bilder',
      'arch.type.video': 'Videos',
      'arch.type.poll': 'Umfragen',
      'arch.type.text': 'Text',
      'arch.saved': 'Gespeichert',
      'arch.save': 'Speichern',
      'arch.unread': 'Ungelesen',
      'arch.read': 'Gelesen',
      'arch.unreadCount': 'Ungelesen · {count}',
      'arch.markAllRead': 'Alle gelesen',
      'arch.refresh': 'Aktualisieren',
      'arch.alerts': 'Meldungen',
      'arch.alertsOn': 'Meldungen an',
      'arch.alertsBlocked': 'Blockiert',
      'arch.alertsTitle': 'Benachrichtigung bei neuen Übertragungen, solange dieser Tab geöffnet ist.',
      'arch.alertsOnTitle': 'Prüft alle 5 Minuten auf neue Übertragungen.',
      'arch.alertsBlockedTitle': 'Browser-Benachrichtigungen sind blockiert. Aktiviere sie in den Website-Einstellungen.',
      'arch.health': 'Archivstatus',
      'arch.activity': 'Archivaktivität',
      'arch.loadMore': 'Weitere Übertragungen laden',
      'arch.loadHistory': 'Älteres Archiv laden',
      'arch.loadHistoryMonth': 'Archiv {month} laden ({count})',
      'arch.allChannel': 'Alle',

      'dlg.close': 'Schließen',
      'dlg.prev': 'Zurück',
      'dlg.next': 'Weiter',
      'dlg.mediaViewer': 'Medienansicht',
      'dlg.fullscreen': 'Vollbild',
      'dlg.exitFullscreen': 'Vollbild beenden',
      'dlg.exportState': 'Status als JSON exportieren',
      'dlg.importState': 'Status als JSON importieren',
      'dlg.shareTitle': 'Übertragung teilen',
      'dlg.transmission': 'Übertragung',
      'dlg.quoted': 'Zitierte Übertragung',
      'dlg.original': 'Original',
      'dlg.share': 'Teilen',
      'dlg.copy': 'Kopieren',
      'dlg.pollResults': 'Umfrageergebnisse',
      'dlg.articleSource': 'ARTIKEL · QUELLE ÖFFNEN ↗',
      'dlg.openVideoSource': 'Videoquelle öffnen ↗',
      'dlg.loadingVideo': 'Video wird geladen…',
      'dlg.videoUnavailable': '{msg} — versuche die Quelle oder den Originalbeitrag.',
      'dlg.pip': 'Bild-in-Bild',
      'dlg.pipUnavailable': 'Bild-in-Bild ist für dieses Video nicht verfügbar.',
      'dlg.videoPlaceholder': '▶ Videoübertragung',
      'dlg.mediaCount': '{count} Medien',
      'dlg.toggleBookmark': 'Lesezeichen umschalten',
      'dlg.openFrom': 'Übertragung von {channel} öffnen',
      'dlg.openMedia': '{type} {index} öffnen',
      'dlg.viewAttachment': 'Anhang {index} ansehen',
      'dlg.typeVideo': 'Video',
      'dlg.typeImage': 'Bild',

      'share.linkAria': '{label}-Link',
      'share.copied': '{label}-Link kopiert.',
      'share.manual': 'Bitte den Link manuell markieren und kopieren.',
      'share.none': 'Keine teilbare Beitrags-ID verfügbar.',

      'status.retrieving': 'Archiv wird abgerufen…',
      'status.snapshotErr': 'Snapshot konnte nicht abgerufen werden. {msg}',
      'status.shardErr': '{month} konnte nicht geladen werden: {msg}',
      'status.transmissions': '{count} Übertragungen',
      'status.transmissionsTotal': '{count} Übertragungen / {total} gesamt',
      'status.showing': '{count} angezeigt',
      'status.updated': 'Aktualisiert {date}',
      'status.empty': 'Keine passenden Übertragungen.',

      'toast.dismiss': 'Benachrichtigung schließen',
      'toast.load': 'Laden',
      'toast.newOne': 'Neue Übertragung von {channel}',
      'toast.newMany': '{count} neue Übertragungen verfügbar',
      'toast.newBatchTitle': '{count} neue Übertragungen',
      'toast.newBatchBody': 'Neue Beiträge wurden dem Archiv hinzugefügt.',
      'toast.newPostBody': 'Neue Übertragung empfangen.',
      'toast.paused': 'Meldungen pausiert.',
      'toast.blocked': 'Browser-Benachrichtigungen sind blockiert. Erlaube sie in den Website-Einstellungen.',
      'toast.declined': 'Berechtigung abgelehnt. Meldungen bleiben deaktiviert.',
      'toast.enabled': 'Meldungen aktiviert — Prüfung alle 5 Minuten.',

      'act.personal': 'Persönliche Aktivität',
      'act.visits': 'Seitenaufrufe',
      'act.opens': 'Beitragsöffnungen',
      'act.distinct': 'Unterschiedliche Beiträge geöffnet',
      'act.readIn': 'Im Archiv gelesen',
      'act.unreadIn': 'Im Archiv ungelesen',
      'act.savedIn': 'Im Archiv gespeichert',
      'act.progress': 'Lesefortschritt',
      'act.allTransmissions': 'Alle Übertragungen',
      'act.byChannel': 'Nach Kanal',
      'act.byType': 'Nach Inhaltstyp',
      'act.readRatio': '{read} / {total} gelesen',
      'act.rowMeta': '{unread} ungelesen · {saved} gespeichert · {pct}% gelesen',
      'act.progressAria': 'Lesefortschritt für {label}',
      'act.note': 'Inhaltstypen können sich überschneiden. Der Fortschritt basiert auf geladenen Beiträgen.',
      'act.exported': 'Status exportiert.',
      'act.imported': '{saved} gespeicherte und {read} gelesene IDs importiert.',
      'act.importErr': 'Import fehlgeschlagen: {msg}',
      'act.invalidBackup': 'Ungültiges Backup-Format',

      'hlth.lastUpdate': 'Letzte Archivaktualisierung',
      'hlth.lastRss': 'Letzter RSS-Erfolg',
      'hlth.lastEnrich': 'Letzter Anreicherungsversuch',
      'hlth.loaded': 'Geladene Übertragungen',
      'hlth.total': 'Archivierte Übertragungen gesamt',
      'hlth.enriched': 'Angereichert',
      'hlth.videos': 'Video-URLs',
      'hlth.pendingThumbs': 'Ausstehende Videovorschauen',
      'hlth.errors': 'RSS-Fehler',
      'hlth.none': 'Keine',
      'hlth.unknown': 'Unbekannt',
      'hlth.available': 'Verfügbar',
      'hlth.unavailable': 'Nicht verfügbar — zwischengespeicherte Beiträge erhalten',
      'hlth.lastSuccess': 'Letzter Erfolg: {date}',
      'hlth.lastProvider': 'Letzter erfolgreicher Anbieter: {provider}',
    },

    ja: {
      'meta.home.title': 'Licht Kreis — ヴェールの向こうへ',
      'meta.home.desc': 'Licht Kreis — 虚ろな夜のヴェールの向こうにある静かなネットワーク。',
      'meta.archive.title': 'インテリジェンスアーカイブ — Licht Kreis',
      'meta.archive.desc': 'インテリジェンスアーカイブ — Ananta、Burn Nor Blaze、Miresi、MyriaSands、Neverness to Everness、Rewinding Cadence、Silver Palace を追跡する Licht Kreis の RSS リーダー。',
      'lang.aria': '言語',
      'ui.appearance': '外観',
      'ui.theme': 'テーマ',
      'ui.effect': 'タイルのアニメーション',
      'ui.slide': 'スライド',
      'ui.turnstile': '回転',
      'ui.classic': 'クラシック',
      'ui.pause': '動きを一時停止',
      'ui.play': '動きを再開',
      'ui.reduce': '端末の設定で動きが制限されています。',
      'ui.live': 'ライブタイル',
      'ui.latest': '最新の通信',
      'ui.channels': '{count} チャンネル',
      'ui.code': 'ソースコード',

      'nav.aria': 'メインナビゲーション',
      'nav.circle': 'サークル',
      'nav.operatives': '工作員',
      'nav.work': 'サークルの記録',
      'nav.archive': 'インテリジェンスアーカイブ',
      'nav.orgArchive': '組織アーカイブ',

      'hero.eyebrow': 'ヴェールの向こうからの信号',
      'hero.title': '虚ろな夜の<br><em>ヴェールの向こうへ。</em>',
      'hero.desc': 'アイデンティティ、創造物、そして遠くの前哨基地を結ぶ静かな通過点。すべての信号が誰にでも向けられているわけではありません。',
      'hero.discover': 'サークルに入る',
      'hero.markAria': 'Licht Kreis ロゴ',
      'hero.capTop': 'LICHT KREIS · インナーサークル',
      'hero.capBottom': '見えざるものの秩序',
      'hero.metaLeft': '虚ろな夜を観測中',
      'hero.metaRight': 'メキシコ',

      'id.eyebrow': '登録済みシグナル · 制限インデックス',
      'id.title': '二つのアイデンティティ。<br><em>一つのサークル。</em>',
      'id.note': '二つの異なる署名が記録されています。それぞれの痕跡が残る場所へ辿ってください。',
      'id.d1.sub': '第一指定 · 公開通信',
      'id.d1.foot': '第一指定',
      'id.d2.sub': '第二指定 · 異界の探求',
      'id.d2.foot': '第二指定',

      'else.eyebrow': '既知の記録を越えて',
      'else.title': 'アーカイブは<br><em>開かれたまま。</em>',
      'else.desc': 'サークルは登録されたアイデンティティの外にも広がっています。ここには実験が保存され、道具が鍛えられ、探し方を知る者のために記録の断片が置かれています。',
      'else.cta': '組織アーカイブへ入る',

      'footer.motto': '夜に証人がいないことはない。',

      'arch.return': 'LICHT KREIS / 戻る',
      'arch.division': '情報部門',
      'arch.eyebrow': '制限インデックス · 公開通信',
      'arch.title': '受信通信。',
      'arch.subtitle': '虚ろな夜のヴェールの向こうから収集された信号。',

      'arch.channelsAria': 'チャンネル',
      'arch.searchPlaceholder': '通信を検索 (/)',
      'arch.searchAria': '通信を検索',
      'arch.viewAria': 'ギャラリー表示',
      'arch.view.masonry': 'メーソンリー',
      'arch.view.square': 'スクエア',
      'arch.sortAria': '並び替え',
      'arch.sort.new': '新しい順',
      'arch.sort.old': '古い順',
      'arch.mediaFilterAria': 'メディア絞り込み',
      'arch.type.all': 'すべて',
      'arch.type.image': '画像',
      'arch.type.video': '動画',
      'arch.type.poll': 'アンケート',
      'arch.type.text': 'テキスト',
      'arch.saved': '保存済み',
      'arch.save': '保存',
      'arch.unread': '未読',
      'arch.read': '既読',
      'arch.unreadCount': '未読 · {count}',
      'arch.markAllRead': 'すべて既読',
      'arch.refresh': '更新',
      'arch.alerts': '通知',
      'arch.alertsOn': '通知オン',
      'arch.alertsBlocked': '通知ブロック',
      'arch.alertsTitle': 'このタブを開いている間に新しい通信が届くと通知します。',
      'arch.alertsOnTitle': '5分ごとに新しい通信を確認しています。',
      'arch.alertsBlockedTitle': 'このサイトのブラウザ通知がブロックされています。サイト設定で許可してください。',
      'arch.health': 'アーカイブ状態',
      'arch.activity': '閲覧アクティビティ',
      'arch.loadMore': 'さらに読み込む',
      'arch.loadHistory': '過去のアーカイブを読み込む',
      'arch.loadHistoryMonth': '{month} のアーカイブを読み込む ({count})',
      'arch.allChannel': 'すべて',

      'dlg.close': '閉じる',
      'dlg.prev': '前へ',
      'dlg.next': '次へ',
      'dlg.mediaViewer': 'メディアビューアー',
      'dlg.fullscreen': '全画面',
      'dlg.exitFullscreen': '全画面を終了',
      'dlg.exportState': '状態をJSONで書き出し',
      'dlg.importState': 'JSONから状態を読み込み',
      'dlg.shareTitle': '通信を共有',
      'dlg.transmission': '通信',
      'dlg.quoted': '引用された通信',
      'dlg.original': '元の投稿',
      'dlg.share': '共有',
      'dlg.copy': 'コピー',
      'dlg.pollResults': 'アンケート結果',
      'dlg.articleSource': '記事 · 元ソースを開く ↗',
      'dlg.openVideoSource': '動画ソースを開く ↗',
      'dlg.loadingVideo': '動画を読み込み中…',
      'dlg.videoUnavailable': '{msg} — ソースまたは元の投稿を確認してください。',
      'dlg.pip': 'ピクチャー・イン・ピクチャー',
      'dlg.pipUnavailable': 'この動画ではピクチャー・イン・ピクチャーを利用できません。',
      'dlg.videoPlaceholder': '▶ 動画通信',
      'dlg.mediaCount': 'メディア {count}件',
      'dlg.toggleBookmark': 'ブックマーク切り替え',
      'dlg.openFrom': '{channel} の通信を開く',
      'dlg.openMedia': '{type} {index} を開く',
      'dlg.viewAttachment': '添付ファイル {index} を表示',
      'dlg.typeVideo': '動画',
      'dlg.typeImage': '画像',

      'share.linkAria': '{label} のリンク',
      'share.copied': '{label} のリンクをコピーしました。',
      'share.manual': 'リンクを選択して手動でコピーしてください。',
      'share.none': '共有可能な投稿IDがありません。',

      'status.retrieving': 'アーカイブを取得中…',
      'status.snapshotErr': 'スナップショットを取得できませんでした。{msg}',
      'status.shardErr': '{month} を読み込めませんでした: {msg}',
      'status.transmissions': '{count} 件の通信',
      'status.transmissionsTotal': '{count} 件 / 全 {total} 件',
      'status.showing': '{count} 件表示中',
      'status.updated': '更新 {date}',
      'status.empty': '一致する通信はありません。',

      'toast.dismiss': '通知を閉じる',
      'toast.load': '読み込む',
      'toast.newOne': '{channel} から新しい通信',
      'toast.newMany': '新しい通信が {count} 件あります',
      'toast.newBatchTitle': '新しい通信 {count} 件',
      'toast.newBatchBody': 'アーカイブに新しい投稿が追加されました。',
      'toast.newPostBody': '新しい通信を受信しました。',
      'toast.paused': '通知を一時停止しました。',
      'toast.blocked': 'ブラウザ通知がブロックされています。サイト設定で許可してください。',
      'toast.declined': '通知の許可が拒否されました。通知はオフのままです。',
      'toast.enabled': '通知を有効にしました — 5分ごとに確認します。',

      'act.personal': '個人アクティビティ',
      'act.visits': 'ページ読み込み数',
      'act.opens': '投稿を開いた回数',
      'act.distinct': '閲覧した投稿数',
      'act.readIn': '既読数',
      'act.unreadIn': '未読数',
      'act.savedIn': '保存数',
      'act.progress': '閲覧進捗',
      'act.allTransmissions': 'すべての通信',
      'act.byChannel': 'チャンネル別',
      'act.byType': '種類別',
      'act.readRatio': '{read} / {total} 既読',
      'act.rowMeta': '未読 {unread} · 保存 {saved} · {pct}% 既読',
      'act.progressAria': '{label} の閲覧進捗',
      'act.note': 'コンテンツの種類は重複する場合があります。進捗は読み込み済みの投稿を反映します。',
      'act.exported': '状態を書き出しました。',
      'act.imported': '保存 {saved} 件・既読 {read} 件を読み込みました。',
      'act.importErr': '読み込みに失敗しました: {msg}',
      'act.invalidBackup': '無効なバックアップ形式です',

      'hlth.lastUpdate': '最終アーカイブ更新',
      'hlth.lastRss': '最終RSS取得成功',
      'hlth.lastEnrich': '最終メタデータ補完試行',
      'hlth.loaded': '読み込み済み通信数',
      'hlth.total': 'アーカイブ総数',
      'hlth.enriched': '補完済み',
      'hlth.videos': '動画URL数',
      'hlth.pendingThumbs': 'プレビュー待ち動画',
      'hlth.errors': 'RSSエラー',
      'hlth.none': 'なし',
      'hlth.unknown': '不明',
      'hlth.available': '利用可能',
      'hlth.unavailable': '利用不可 — キャッシュを保持中',
      'hlth.lastSuccess': '最終成功: {date}',
      'hlth.lastProvider': '最終成功プロバイダー: {provider}',
    },
  };

  function normalizeLang(raw) {
    if (!raw) return null;
    const code = String(raw).toLowerCase();
    if (code.startsWith('es')) return 'es-419';
    if (code.startsWith('de')) return 'de';
    if (code.startsWith('ja')) return 'ja';
    if (code.startsWith('en')) return 'en';
    return null;
  }

  function detectLang() {
    try {
      const saved = normalizeLang(localStorage.getItem(LANG_KEY));
      if (saved) return saved;
    } catch {
      /* ignore */
    }
    const candidates = Array.isArray(navigator.languages) && navigator.languages.length
      ? navigator.languages
      : [navigator.language];
    for (const c of candidates) {
      const match = normalizeLang(c);
      if (match) return match;
    }
    return 'en';
  }

  let current = detectLang();

  function t(key, vars = {}) {
    const str = DICT[current]?.[key] ?? DICT.en[key] ?? key;
    return str.replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : `{${k}}`));
  }

  function applyDom(root = document) {
    document.documentElement.lang = current;

    root.querySelectorAll('[data-i18n]').forEach((node) => {
      node.textContent = t(node.dataset.i18n);
    });
    root.querySelectorAll('[data-i18n-html]').forEach((node) => {
      node.innerHTML = t(node.dataset.i18nHtml);
    });
    root.querySelectorAll('[data-i18n-attr]').forEach((node) => {
      for (const pair of node.dataset.i18nAttr.split(',')) {
        const [attr, key] = pair.split(':').map((s) => s.trim());
        if (attr && key) node.setAttribute(attr, t(key));
      }
    });

    const titleKey = document.body?.dataset?.titleKey;
    if (titleKey) document.title = t(titleKey);
    const descKey = document.body?.dataset?.descKey;
    if (descKey) {
      const meta = document.querySelector('meta[name="description"]');
      if (meta) meta.setAttribute('content', t(descKey));
    }

    document.querySelectorAll('.lang-switch').forEach((sel) => {
      sel.value = current;
      sel.setAttribute('aria-label', t('lang.aria'));
    });
  }

  function setLang(lang) {
    const next = normalizeLang(lang) || 'en';
    current = next;
    try {
      localStorage.setItem(LANG_KEY, next);
    } catch {
      /* ignore */
    }
    applyDom();
    document.dispatchEvent(new CustomEvent('lk:langchange', { detail: { lang: next } }));
  }

  function initSwitcher() {
    document.querySelectorAll('.lang-switch').forEach((sel) => {
      if (!sel.options.length) {
        for (const code of SUPPORTED) {
          const opt = document.createElement('option');
          opt.value = code;
          opt.textContent = LABELS[code];
          opt.lang = code;
          sel.append(opt);
        }
      }
      sel.hidden = false;
      sel.value = current;
      sel.addEventListener('change', (e) => setLang(e.target.value));
    });
  }

  window.LK_I18N = {
    t,
    getLang: () => current,
    setLang,
    applyDom,
    SUPPORTED,
    LABELS,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      initSwitcher();
      applyDom();
    });
  } else {
    initSwitcher();
    applyDom();
  }
})();
