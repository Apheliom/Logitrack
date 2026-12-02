# Findings & Arquitectura Técnica - LogiTrack

## 1. Descubrimientos de Patrones (.agent-skills)
Del análisis de la suite de habilidades en `.agent-skills`, se extraen los siguientes lineamientos mandatorios para el diseño e implementación del sistema:

* **React Best Practices (`react-best-practices`):**
  * **Eliminación de cascadas (Waterfalls):** Uso de `Promise.all` para lecturas independientes concurrentes (`async-parallel`). Inicio temprano de promesas y resolución tardía (`async-api-routes`).
  * **Optimización de Bundles:** Prohibido el uso de barrel files masivos (`bundle-barrel-imports`). Importaciones directas de componentes e íconos (ej. `lucide-react/dist/esm/icons/...` o direct imports).
  * **Optimización de Re-renders:** Aislamiento de estados de telemetría GPS en subcomponentes dedicados (el movimiento frecuente de marcadores no debe re-renderizar todo el árbol del dashboard ni la barra de navegación).
* **Composition Patterns (`composition-patterns`):**
  * Reemplazo de proliferación de props booleanas por componentes compuestos (`Compound Components`) para modales, paneles de control y tarjetas de órdenes.
  * Inversión de control y paso de contexto compartido (`DeliveryOrderContext`, `AuthContext`).
* **Web Interface Guidelines (`web-design-guidelines`):**
  * Estados de carga inmediatos (skeletons y micro-spinners con `aria-busy`).
  * Retroalimentación visual accesible para estados de órdenes (`PENDIENTE`, `EN_CAMINO`, `ENTREGADO`).
  * Formularios con validación en tiempo real y soporte accesible de teclado.

---

## 2. Compatibilidad con Supabase (PostgreSQL)
* Esquema SQL 100% estándar y compatible con Supabase (Postgres 15+).
* Tablas con tipos de datos nativos: `UUID`, `TIMESTAMPTZ`, `VARCHAR`, `NUMERIC` (para coordenadas `latitude` y `longitude`), `JSONB` (para paradas y metadatos de rutas).
* El sistema puede conectarse directamente mediante cadena de conexión PostgreSQL (`DATABASE_URL = postgresql://postgres:[password]@db.[ref].supabase.co:5432/postgres`) o ejecutarse localmente con Docker Postgres.

---

## 3. Especificación de Autenticación y Autorización
* **Algoritmo:** JWT (JSON Web Tokens) firmado con `HS256` y expiración configurable (e.g. 24h).
* **Hash de contraseñas:** `bcryptjs` con salt rounds = 10.
* **Roles del Sistema (RBAC):**
  * `ADMIN`: Gestión de despachos, carga de órdenes, optimización de rutas, monitoreo global.
  * `DRIVER`: Visualización de pedidos asignados, confirmación de entregas con firma digital, transmisión de GPS.
  * `CLIENT`: Consulta de tracking mediante token o cuenta de cliente.
* **Endpoints de Auth:**
  * `POST /api/auth/register` (Registro de usuario con rol y validación de campos obligatorios).
  * `POST /api/auth/login` (Autenticación, verificación de hash y emisión de JWT).
  * `GET /api/auth/me` (Validación de sesión y obtención de datos del usuario autenticado).

---

## 4. Estructura de Directorios del Proyecto
```
logitrack/
├── findings.md                # Bitácora técnica y registro de descubrimientos
├── docker-compose.yml         # Orquestación de contenedores para implantación
├── server/                    # Backend Node.js + Express + Socket.io
│   ├── .env.example
│   ├── src/
│   │   ├── config/            # DB (Supabase/Postgres pool) y variables
│   │   ├── controllers/       # Controladores Auth, Orders, Routes, Tracking
│   │   ├── middleware/        # Auth JWT y validadores de rol
│   │   ├── routes/            # Definición de rutas REST
│   │   ├── services/          # Algoritmo de optimización 2-opt y simulación GPS
│   │   ├── sockets/           # Handler de Socket.io para telemetría en vivo
│   │   └── server.js          # Punto de entrada HTTP y WS
│   └── package.json
└── client/                    # Frontend React Vite + Tailwind CSS + Leaflet
    ├── .env.example
    ├── src/
    │   ├── api/               # Clientes Axios / Fetch centralizados
    │   ├── components/        # Componentes UI (Map, Modals, Forms, Metrics)
    │   ├── context/           # AuthContext y SocketContext
    │   ├── pages/             # Login, Register, AdminDashboard, DriverApp, PublicTracking
    │   ├── App.jsx
    │   └── main.jsx
    └── package.json
```


---

## 5. Diagnóstico de Telemetría GPS y Tracking de Cliente en Tiempo Real
* **Hallazgo 1 (Filtro SQL en `getOrderByTracking`):** En `server/src/controllers/orderController.js`, la consulta SQL omitía `d.id AS driver_id` y `o.assigned_driver_id`. Esto provocaba que en el cliente (`PublicTrackingPage.jsx`) `order.driver_id` fuera `undefined`, imposibilitando mapear la posición recibida por Socket.io (`driverLocations[order.driver_id]`).
* **Hallazgo 2 (Condición de renderizado de coordenadas):** En `PublicTrackingPage.jsx`, la variable `currentDriverCoords` exigía estrictamente `order.driver_lat && order.driver_lng`. Si la base de datos tenía valores nulos iniciales, la posición del socket era descartada.
* **Hallazgo 3 (Visualización de trayectoria):** En el mapa del cliente solo existían marcadores aislados de destino y conductor, sin una polilínea continua de aproximación ni ajuste de encuadre automático (`fitBounds`).
* **Hallazgo 4 (Activación manual de GPS en Driver):** En `DriverView.jsx`, la transmisión GPS iniciaba inactiva (`gpsActive = false`), dependiendo de una pulsación manual del usuario. Requiere auto-arranque en el montaje (`useEffect`) con fallback de posición garantizada.


## 6. Implementación de Validación de Entrega (POD Cliente) y Telemetría Permanente
* **Endpoint de Retroalimentación:** Incorporado `POST /api/orders/track/:trackingNumber/feedback` en `orderRoutes.js` y `orderController.js`, permitiendo al receptor validar si él personalmente firmó o si fue un tercero (`client_confirmed_received`, `client_recipient_relationship`), además de registrar una calificación (`client_rating`, 1-5 estrellas) y observación (`client_feedback`).
* **Telemetría Conductor Continua:** Modificado `DriverView.jsx` para arrancar automáticamente la geolocalización al montar la vista (`watchPosition`), con temporizador de respaldo continuo (pulso cada 4 segundos) hacia el backend y canal WebSocket (`telemetry:driver_location`).
* **Visualización de Trayectoria Dinámica:** Actualizado `PublicTrackingPage.jsx` con `<Polyline />` de alto contraste en tiempo real y componente `<MapBoundsUpdater />` para auto-encuadrar al conductor y al destino de manera continua sin recargas de página.


## 7. Reubicación Operativa a Cabudare Centro y Simulación de Recorrido en Driver
* **Hallazgo 1 (Origen Operativo / Depósito):** El sistema utilizaba coordenadas por defecto de Bogotá (4.6534, -74.0836) en `schema.sql`, `routeController.js`, `gpsSimulator.js` y `CustomerStorePage.jsx`. Se unifica la ubicación del Almacén Central en **Cabudare Centro (Lara, Venezuela)** en lat: `10.0305`, lng: `-69.2635`.
* **Hallazgo 2 (Visualización de Ruta en Driver):** `DriverView.jsx` carecía de visualización cartográfica directa para el conductor. Se planifica integrar un mapa interactivo que muestre el almacén central de origen en Cabudare Centro, la posición del repartidor, las paradas asignadas y la polilínea del trayecto.
* **Hallazgo 3 (Simulador Interactivo de Recorrido para Defensa):** Se incorporará un control de "Simulación de Recorrido" directamente en el terminal del repartidor (`DriverView.jsx`) que interpole progresivamente pasos hacia los destinos asignados y emita los eventos GPS por WebSocket, permitiendo verificar el movimiento sincronizado en tiempo real en la vista de Repartidor, Cliente y Administrador.


## 8. Arquitectura y Colorimetría del Frontend (Basado en .agent-skills)
* **Colorimetría Logística Profesional (Design Tokens):**
  * Fondo y Canvas: `slate-100/80` (`#f1f5f9`), tarjetas en `bg-white` con bordes nítidos `border-slate-200/80` y sombras rasantes `shadow-xs` para evitar monotonía blanca y definir separaciones claras.
  * Primario y Enfoque: Azul Logístico Profundo / Tech Indigo (`#1d4ed8` - `#2563eb`).
  * Telemetría y Estados Semánticos: Esmeralda (`#059669`) para entregas y GPS vivo, Azul Cobalto (`#0284c7`) para tránsito, Ámbar (`#d97706`) para pedidos pendientes, y Carmesí (`#dc2626`) para prioridad urgente. Cero emojis; iconos vectoriales Lucide y SVGs geométricos exclusivamente.
* **Patrones de Composición (`composition-patterns`):**
  * Componentes compuestos para órdenes y tarjetas operativas (`Card`, `Card.Header`, `Card.Content`, `Card.Footer`).
  * Variantes explícitas tipadas (`StatusBadge variant="IN_TRANSIT"`) eliminando props booleanas redundantes.
  * Aislamiento del estado de telemetría en sub-árboles de mapa para evitar re-renderizados innecesarios del dashboard y de la barra de navegación.
* **Optimización de Rendimiento (`react-best-practices`):**
  * Skeletons accesibles (`aria-busy="true"`) para la carga de datos.
  * `createPortal` para el aislamiento de modales de firma, alertas periciales y avisos de geocerca directamente en `document.body` con índices Z ultra-altos (`z-[9999]`).

---

## 9. Telemetría GPS Móvil Real vs Simulación Académica y Geocerca Anti-Fraude
* **Captura de Telemetría Real por Hardware:** Integración de la Web Geolocation API con `watchPosition` de alta precisión (`enableHighAccuracy: true`) y temporizador keep-alive de 4 segundos. Transmisión continua a través de WebSockets (`telemetry:driver_location`) y persistencia en PostgreSQL (`driver_location_history` y columna JSONB `recent_breadcrumbs` en `drivers`, almacenando cronológicamente las últimas 3 coordenadas registradas).
* **Aislamiento de Simulación Académica:** Cuando el conductor activa la simulación en campus para la defensa de la materia, la variable de referencia `simRunningRef.current` silencia el sensor físico del teléfono, impidiendo que el hardware sobrescriba la trayectoria de prueba.
* **Comportamiento Realista de Simulación hacia Destino:** El simulador interpola una ruta callejera paso a paso entre la posición actual y el destino de entrega registrado. Al llegar al destino final, el vehículo **permanece estacionado en el punto de entrega** (sin bucles continuos) y habilita la opción de "Repetir Simulación a Destino" o proceder con la entrega.
* **Control Anti-Fraude por Geocerca (Haversine <= 100m):** Se implementa la fórmula de Haversine para calcular la distancia ortodrómica exacta entre el repartidor y las coordenadas del cliente (`dest_lat`, `dest_lng`). Si el repartidor intenta "Firmar y Entregar" estando a más de 100 metros, la acción queda bloqueada y se despliega un modal pericial de advertencia indicando la distancia actual y las políticas de auditoría.
* **Bloqueo de Simulación a Repartidores en Disputa:** Si una orden es marcada por un cliente como "NO ENTREGADO" (`is_disputed = true`), el sistema bloquea por completo el modo simulación para ese conductor, forzándolo a emitir su señal de GPS de hardware real en su retorno al Almacén Central de Cabudare.
  * Lecturas concurrentes con `Promise.all` para eliminar cascadas (waterfalls).
  * Renderizado condicional mediante ternarios estrictos (`condition ? <A /> : null`).
  * Micro-skeletons con `aria-busy` durante estados de carga para eliminar saltos de maquetación (CLS).


## 9. Depuración de Base de Datos (Limpieza de Órdenes y Preservación de Cuentas de Acceso)
* **Estructura DDL Completa:** Conservación íntegra de las tablas `users`, `drivers`, `orders`, `delivery_routes` y `order_status_logs`.
* **Cuentas de Entrada (Credenciales Base):** Se mantienen exclusivamente los 3 usuarios esenciales de entrada para autenticación JWT (`admin@logitrack.com`, `driver1@logitrack.com` y `cliente@logitrack.com`) junto con el registro operativo de `drivers` en Cabudare Centro (`10.0305, -69.2635`).
* **Depuración de Datos Ficticios:** Eliminación total de inserciones de prueba en la tabla `orders`, garantizando que la base de datos inicie con 0 pedidos, 0 rutas archivadas y 0 bitácoras simuladas.


## 10. Metadatos Open Graph, Favicon y Previsualización Social (WhatsApp/Browser)
* **Diagnóstico de Previsualización:** En `client/index.html` no existía etiqueta `<link rel="icon">` (mostrando el icono genérico de globo terráqueo en la pestaña del navegador) ni etiquetas meta Open Graph (`og:title`, `og:description`, `og:image`), provocando que al compartir la URL `https://securitrace-op7o.onrender.com/` en WhatsApp o mensajería no se mostrara miniatura, logo ni descripción.
* **Solución de Identidad de Marca:**
  * Creación de `client/public/favicon.svg` y `favicon.png` utilizando el isotipo oficial del pin vectorial de LogiTrack.
  * Generación de `client/public/og-image.png` (1200x630 px) con Pillow, integrando el logotipo, gradiente tecnológico y tipografía de identidad.
  * Configuración completa de metaetiquetas en `client/index.html` (`description`, `og:title`, `og:description`, `og:image`, `twitter:card`).

---

## 9. Actualización Técnica de Seguridad y Auditoría Forense (Sesión Actual)
* **Corrección de Polilíneas Fantasma en LiveFleetMap:** Se vinculó el renderizado de la ruta a la existencia de órdenes en estado `IN_TRANSIT` o `ASSIGNED`. En `AdminDashboard.jsx`, cuando el filtro activo es `PENDING` o `DELIVERED`, se pasa `activeRoute = null` explícitamente, garantizando que el mapa no trace conexiones erróneas al depósito central.
* **Control de Turno para Conductor:** Se implementó en `DriverView.jsx` el conmutador de estado operativo (`ON_DELIVERY`, `IDLE`, `OFFLINE`) conectado a `PATCH /api/drivers/:id/status`, permitiendo a los choferes indicar si están en ruta, disponibles o fuera de servicio.
* **Validación de Entrega y Alerta Pericial por Firma Desconocida:**
  * En `PublicTrackingPage.jsx`, la entrega completada se destaca con un banner superior en verde esmeralda.
  * Formulario de validación de 3 opciones: `SELF` ("Fui yo personalmente"), `THIRD_PARTY` ("Tercero autorizado") y `NOT_RECEIVED` ("¡ALERTA! Yo NO lo recibí / Firma desconocida").
  * Si se selecciona `NOT_RECEIVED`, el backend (`orderController.js`) actualiza `is_disputed = true`, congela la telemetría actual del repartidor (`dispute_lat`, `dispute_lng`), inserta una entrada de auditoría forense en `order_status_logs` y emite el evento socket `alert:delivery_dispute` en tiempo real a administradores y al terminal del conductor.
* **Superposición de Modales (Portal React):** El modal de edición de datos de conductores en `AdminDriversPage.jsx` fue reestructurado utilizando `createPortal(..., document.body)` con índice `z-[9999]`, eliminando el problema de corte visual y garantizando que el fondo oscuro cubra completamente la barra de navegación superior.

---

## 10. Sistema de Notificaciones, Rastro Forense y Protocolo de Retorno de Chofer
* **Centro de Notificaciones Unificado (`NotificationMenu.jsx`):**
  * Integrado en la barra superior `Navbar.jsx` para todos los roles con contador reactivo de no leídas (`system_notifications`).
  * Conexión Socket.io en tiempo real a los canales `notification:new` y `alert:delivery_dispute`.
  * Generador acústico pericial con la API nativa `AudioContext` para alertas de dos tonos en eventos de disputa.
* **Historial de Telemetría Satelital (`driver_location_history`):**
  * Almacenamiento continuo de las coordenadas del chofer en cada emisión socket `driver:send_gps` y llamadas al endpoint `POST /drivers/:id/location`.
  * Al confirmarse un reporte `NOT_RECEIVED`, se extrae el snapshot cronológico de los últimos 30 puntos en la columna `dispute_trail` de la orden y se expone en `GET /drivers/:driverId/history`.
  * Visualización en `LiveFleetMap.jsx` mediante polilínea roja punteada (`#ef4444`) con marcadores interactivos de las coordenadas previas a la presunta entrega.
* **Garantía de Polilínea Azul en Modo "En Ruta":**
  * En `LiveFleetMap.jsx`, se asegura el cálculo determinista del recorrido conectando el Almacén Central de Cabudare, las coordenadas en vivo de los conductores asignados y los destinos en tránsito, mostrándose siempre que el filtro sea `IN_TRANSIT` o `ALL`.
* **Protocolo de Retorno al Almacén y Alarma Cada 5 Segundos en `DriverView.jsx`:**
  * Si un chofer tiene un pedido disputado, se activa un ciclo de alarma sonora/visual cada 5 segundos exigiendo retorno inmediato al Almacén Central (`10.0305, -69.2635`).
  * Dispone de widget de telemetría activa en red (`navigator.onLine`, socket en vivo y lat/lng actual) y botón de navegación directa con Google Maps.
  * Endpoint `POST /orders/:id/ack-return` para que el conductor confirme formalmente el acuse de recibo de la orden de retorno a base, deteniendo la sirena.
  * Para los demás compañeros de la flota, se despliega un banner de alerta con modal para enviar testimonios o información relevante (`POST /orders/:id/dispute-tip`) directo a la bitácora del despacho central.

---

## 11. Auditoría del Rastro Forense en Mapas y Rediseño Visual de "Mis Compras"
* **Diagnóstico y Corrección de "Ver Trayectoria Forense" (`AdminDashboard.jsx` & `LiveFleetMap.jsx`):**
  * **Causa Raíz:** La columna `dispute_trail` proveniente de la consulta SQL podía deserializarse como cadena de texto en vez de objeto o arreglo en ciertas instancias de PostgreSQL, provocando que la comprobación `Array.isArray()` fallara en `LiveFleetMap.jsx`. Adicionalmente, `MapContainer` en Leaflet no recalculaba automáticamente el encuadre (viewport) al modificarse los puntos del rastro.
  * **Solución Aplicada:** Se implementó `MapFocusController` utilizando el hook `useMap()` de `react-leaflet` para ajustar el encuadre mediante `map.fitBounds(L.latLngBounds(trailCoords))` con padding y zoom dinámico. En `handleShowTrail`, se fuerza la decodificación defensiva con `JSON.parse` y se ejecuta un scroll suave interactivo hacia el contenedor `#fleet-map-container`.
* **Rediseño Integral de la Interfaz del Cliente (`ClientOrdersPage.jsx`):**
  * Se dotó a cada tarjeta de pedido de una identidad cromática de alto impacto según su estado: Esmeralda para `DELIVERED`, Índigo para `IN_TRANSIT`, Azul cielo para `ASSIGNED`, Ámbar para `PENDING` y Carmesí para `DISPUTED`.
  * En los pedidos entregados, el botón de acción principal se actualizó a *"Ver Historial"*.
  * Se incorporó el **Panel In-Line de Validación y Calificación**: el cliente puede calificar con 1 a 5 estrellas, dejar comentarios y validar la recepción (`SELF`, `THIRD_PARTY`, `NOT_RECEIVED`) directamente en su lista de compras, sin necesidad de ser redirigido a la página de rastreo.

---

## 12. Restricción de Registro Administrativo, Auditoría de Autenticación y Factibilidad KYC
* **Blindaje del Registro Público contra Cuentas de Administrador:**
  * En `server/src/controllers/authController.js`, se implementó una verificación estricta sobre el campo `role`. Si se intenta enviar `role: 'ADMIN'`, el servidor responde con error `403 Forbidden` (`Acceso restringido: No está permitido el autoregistro de cuentas de Administrador`). Los únicos roles permitidos en el registro público son `CLIENT` y `DRIVER`.
  * En `client/src/pages/RegisterPage.jsx`, se eliminó la opción `ADMIN` del selector visual (`Select`), limitando la selección exclusivamente a "Cliente (Comprador)" y "Repartidor (Conductor)". Además, al completar el registro, los clientes son redirigidos automáticamente al catálogo de compras (`/store`).
* **Auditoría Integral del Sistema y Endpoints:**
  * Verificación automatizada de registro y login tanto para perfiles cliente como conductor.
  * Verificación de persistencia en PostgreSQL / Supabase y validación de hash bcrypt de contraseñas.
* **Evaluación Técnica de Factibilidad: Módulo KYC (Reconocimiento Facial y Cédula de Identidad):**
  * **Factibilidad:** 100% viable en la arquitectura MERN/PERN actual.
  * **Alternativa A (Nativa / Frontend WebRTC + Canvas + Base de Datos):**
    * Interfaz en el registro con captura de video en vivo (`navigator.mediaDevices.getUserMedia`) para toma de selfie y captura de imagen frontal/reverso de la Cédula de Identidad.
    * Verificación básica de vivacidad (Liveness detection) mediante Canvas / Shape Detection API (detección de rostro en el encuadre).
    * Almacenamiento seguro en Supabase / PostgreSQL con columnas `kyc_status` (`PENDING`, `VERIFIED`, `REJECTED`), `kyc_document_url` y `kyc_selfie_url`. Permite que el Administrador valide en su panel el documento contra la foto. Costo de implementación: \$0 USD en APIs externas.
  * **Alternativa B (Servicios Cloud IA - OCR & Biometría Automatizada):**
    * Envío de imágenes a microservicio con AWS Rekognition (CompareFaces) o Google Cloud Vision (OCR para extraer nombre y cédula automáticamente y contrastar con los datos del formulario). Requiere credenciales cloud y costo por transacción.

---

## 13. Implementación Integral del Módulo KYC (WebRTC Biométrico y Auditoría Pericial de Cédula)
* **Base de Datos y Esquema:**
  * Se auto-migraron en `server/src/config/db.js` las columnas en `users` y `drivers`:
    `kyc_status` (`UNVERIFIED`, `PENDING`, `VERIFIED`, `REJECTED`), `kyc_document_front`, `kyc_document_back`, `kyc_selfie`, `kyc_submitted_at`, `kyc_verified_at`, `kyc_notes`.
* **Endpoints Backend:**
  * En `server/src/controllers/authController.js`: Recepción de imágenes KYC durante el registro (`register`) y endpoint dedicado `POST /api/auth/kyc/submit`.
  * En `server/src/controllers/driverController.js` y `driverRoutes.js`: Endpoint administrativo `POST /api/drivers/:id/kyc-review` para aprobar (`VERIFIED`) o rechazar (`REJECTED`) expedientes con emisión de notificación y socket en tiempo real.
* **Componente de Captura WebRTC (`KYCCaptureModal.jsx`):**
  * Acceso directo a hardware de cámara web con `navigator.mediaDevices.getUserMedia`.
  * Modo Selfie con óvalo perimetral guía centrado y modo Documento con marco rectangular proporcional a la Cédula de Identidad.
  * Renderizado sobre `<canvas>` con compresión JPEG defensiva (calidad 0.82) para optimizar transferencia de red.
  * Selector alternativo para carga de archivo si la cámara estuviera bloqueada por permisos.
* **Flujo de Registro (`RegisterPage.jsx`):**
  * Integración de tarjetas interactivas de reconocimiento facial y cédula.
  * Para conductores de flota, se requiere obligatoriamente la captura previa para someter el registro a revisión.
* **Módulo de Auditoría en Despacho Central (`AdminDriversPage.jsx`):**
  * Badges visuales de estado KYC en cada fila de conductor (`KYC Verificado`, `KYC Pendiente`, `KYC Rechazado`, `Sin KYC`).
  * Modal pericial con cotejo visual lado a lado (Selfie WebRTC vs Cédula de Identidad Frontal).
  * Panel de dictamen pericial con botones para certificar y habilitar inmediatamente al conductor o rechazar con observaciones archivadas.

---

## 14. Geolocalización Móvil Obligatoria, Telemetría Satelital Real y Traductor de Google Maps
* **Eliminación de Coordenadas Fijas de Cabudare:**
  * En `DriverView.jsx`, se eliminó la inicialización y emisión de coordenadas predeterminadas de Cabudare (`10.0305, -69.2635`). La telemetría solo se emite a partir del sensor físico GPS del teléfono.
  * Si el permiso GPS no ha sido concedido, un modal de pantalla completa bloquea el terminal exigiendo activar la ubicación del celular.
* **Simulación Localizada en Campus (Defensa Académica):**
  * La simulación genera un circuito local con origen en la posición física real donde se encuentra el estudiante en la universidad (radio de 30-50m alrededor del aula), transmitiendo vía socket y REST para que el marcador se mueva en vivo sobre el campus en todos los mapas.
* **Persistencia de Migas de Pan en Base de Datos:**
  * Auto-migrada la columna `recent_breadcrumbs JSONB DEFAULT '[]'::jsonb` en la tabla `drivers`.
  * Tanto en `driverController.js` como en `trackingSocket.js`, cada ping GPS actualiza `current_lat`, `current_lng` e inserta la ubicación en `driver_location_history` y acumula las últimas posiciones en `recent_breadcrumbs`.
  * En `LiveFleetMap.jsx`, se renderiza una polilínea esmeralda (`#10b981`) con la estela reciente del conductor.
* **Sustitución de Redirección Externa a Google Maps:**
  * En `DriverView.jsx`, se suprimió el enlace a `google.com/maps/dir/...`. La navegación hacia el almacén o destinos se visualiza como polilínea interactiva directamente en el mapa Leaflet embebido de la app.
* **Traductor de Google Maps en Tienda (`CustomerStorePage.jsx`):**
  * Se incorporó un parser de enlaces y pines de Google Maps (`maps.google.com`, `goo.gl`, coordenadas `lat, lng`), traduciéndolos automáticamente a `dest_lat` y `dest_lng` para los pedidos.

---

## 15. Desacoplamiento de Coordenadas Estáticas y Propagación de Telemetría Real de Hardware
* **Resolución de `driver_id` en Registro de Repartidores (`authController.js`):**
  * `POST /api/auth/register` ahora extrae el `id` autogenerado de la tabla `drivers` y lo inyecta directamente en la respuesta y el token JWT (`driver_id`), garantizando que el terminal móvil emita telemetría bajo su identidad real en lugar de un UUID de prueba.
* **Propagación Reactiva a Salas de Seguimiento de Clientes (`trackingSocket.js` y `orderController.js`):**
  * Ante la recepción de `driver:send_gps`, el servidor consulta las órdenes activas del conductor y emite `tracking:driver_coords` directamente a las salas de Socket.io de cada pedido (`tracking_${trackingNumber}`), asegurando que el cliente vea la posición exacta de su repartidor sin recargar la página.
  * Los métodos `claimOrder` y `updateOrderStatus` ahora recuperan la orden enriquecida con los datos del conductor (`driver_id`, `driver_lat`, `driver_lng`) antes de emitir los eventos WebSocket.
* **Encuadre Dinámico del Despacho Central (`LiveFleetMap.jsx` y `AdminDashboard.jsx`):**
  * Se desacopló el mapa administrativo del depósito fijo de Cabudare, permitiendo que `MapFocusController` centre y dimensione el mapa prioritariamente alrededor de las posiciones reales de los choferes conectados y sus órdenes pendientes.
  * El popup y badge de cada repartidor exhiben sus coordenadas satelitales en vivo con la etiqueta `GPS Móvil Real`.
  * Se removió el botón obsoleto de simulación artificial de servidor del panel de administración, reemplazándolo por un indicador de estado de telemetría de flota en tiempo real.
* **Captura de Geolocalización Nativa en Tienda (`CustomerStorePage.jsx`):**
  * Se integró el botón "Capturar mi ubicación actual (GPS del teléfono)", permitiendo al cliente fijar automáticamente sus coordenadas de campus universitario mediante la Web Geolocation API sin digitar valores manuales.

---

## 16. Simulador de Ruta Determinista por Calles (Almacén -> Pedido Seleccionado)
* **Origen Fijo y Trazo Vial Real (`DriverView.jsx`):**
  * `fetchSimWaypoints` fija siempre el origen en `WAREHOUSE` (`10.0305, -69.2635`) y el destino exacto en `(dest_lat, dest_lng)` del pedido seleccionado, consultando `router.project-osrm.org/route/v1/driving` (con respaldo de interpolación lineal exacta sin *jitter* matemático).
  * La polilínea del mapa renderiza `simRoutePath` directamente para que el marcador avance estrictamente sobre el trazado visible.
* **Selector de Pedido Específico:**
  * Se integró un desplegable `<select>` (`selectedSimOrderId`) en la barra de simulación que permite elegir qué orden asignada del conductor simular.
* **Bloqueo Persistente de GPS Físico (`simModeRef`):**
  * `simModeRef.current` permanece activo tanto durante la marcha (`simRunning`) como al quedar estacionado en destino (`simCompleted`), evitando que `watchPosition`, `getCurrentPosition` o `keepAliveTimer` sobrescriban la ubicación simulada hasta que el usuario pulse "Volver a GPS Real".

---

## 17. Unificación de Trazado Vial entre Repartidor, Administrador y Cliente
* **Fuente Única de Verdad (`client/src/utils/routeUtils.jsx`):**
  * Se consolidaron `WAREHOUSE`, `fetchStreetRoutePoints`, `samplePathPoints`, el hook reactivo `useUnifiedRoute` y el componente `<UnifiedRouteLayer />` en un único módulo compartido consumido por [DriverView.jsx](file:///C:/Users/Maicol/.gemini/antigravity/scratch/logitrack/client/src/pages/DriverView.jsx), [LiveFleetMap.jsx](file:///C:/Users/Maicol/.gemini/antigravity/scratch/logitrack/client/src/components/Map/LiveFleetMap.jsx) y [PublicTrackingPage.jsx](file:///C:/Users/Maicol/.gemini/antigravity/scratch/logitrack/client/src/pages/PublicTrackingPage.jsx).
* **Sincronización en Vivo por WebSockets (`trackingSocket.js` y `SocketContext.jsx`):**
  * El evento `driver:send_route` persiste temporalmente en memoria (`activeDriverRoutes`) la polilínea activa del repartidor y la retransmite en tiempo real mediante `telemetry:driver_route` (Admin) y `tracking:driver_route` (salas de seguimiento del Cliente), incluyendo snapshot inicial al conectar.
  * Tanto en simulación como en telemetría GPS real, las tres pantallas calculan y dibujan exactamente la misma ruta vial sin duplicación de lógica.

---

## 18. Catálogo Dinámico, Carrito Persistente, Normalización 3FN y Bloqueo KYC de Pedidos
* **Normalización 3FN e Indexación Integral (`schema.sql` y `db.js`):**
  * **`products`:** Catálogo maestro administrable sin programar (`name`, `category`, `price CHECK >= 0`, `description`, `image_url`, `stock CHECK >= 0`, `is_active`, `created_by`), sembrado idempotente e indexado por `(is_active, category)` y `(created_at DESC)`.
  * **`cart_items`:** Carrito persistente en base de datos por usuario (`user_id`, `product_id`, `quantity > 0`) con unicidad `UNIQUE (user_id, product_id)`, índices `idx_cart_items_user` e `idx_cart_items_product`, eliminando redundancias de precios o nombres.
  * **`order_items_detail`:** Detalle normalizado 3FN con columna calculada `subtotal GENERATED ALWAYS AS (unit_price * quantity) STORED` e integridad referencial `ON DELETE CASCADE` hacia `orders`.
  * **Auditoría de Tablas Previas:** Agregado `orders.client_user_id` + índices `idx_orders_client_user`, `idx_orders_disputed`, `idx_users_role_active`, `idx_drivers_kyc_status`, `idx_delivery_routes_driver_status`, `idx_sys_notif_user_unread`, `idx_dispute_tips_created` y `idx_order_logs_changed_by`, además de sincronizar `CHECK` de estado `'DISPUTED'` y columnas KYC/breadcrumbs directamente en `schema.sql`.
* **Módulos de Tienda y Catálogo Admin:**
  * `AdminProductsPage.jsx` (`/admin/products`): Permite al administrador crear, editar, ocultar o eliminar productos con subida y compresión JPEG automática de imágenes o URL externa, propagando `catalog:updated` en vivo.
  * `ProductDetailModal.jsx` y `CartDrawerModal.jsx`: Módulos dedicados para ficha técnica de producto y carrito persistente sincronizado con `/api/cart` (y fusión automática desde `localStorage` para invitados al iniciar sesión).
* **Bloqueo Estricto de Toma de Pedidos por KYC (`orderController.js`, `authController.js`, `DriverView.jsx`):**
  * `claimOrder` verifica en base de datos `drivers.kyc_status === 'VERIFIED'` devolviendo `403 Forbidden` mientras esté `PENDING`, `UNVERIFIED` o `REJECTED`.
  * `DriverView.jsx` escucha `driver:kyc_updated`, refresca el perfil desde `/auth/me`, bloquea el botón de toma de pedidos y habilita captura/reenvío de selfie y cédula hasta que Despacho Central certifique el expediente.

---

## 19. Visibilidad Continua de Ruta en Cliente, Simulación de Desvío + Recálculo Rápido, Foto Completa y Dirección Solo Automática
* **Trayectoria Azul Garantizada en Cliente (`PublicTrackingPage.jsx` y `SocketContext.jsx`):**
  * `SocketContext` expone `socketInstance` reactivo por estado evitando suscripciones perdidas al montar la vista pública, y `PublicTrackingPage.jsx` toma `WAREHOUSE` como origen previsto cuando el repartidor aún no emite coordenadas (`[currentDriverCoords || WAREHOUSE, dest]`).
* **Simulación de Desvío y Recálculo de Ruta Más Rápida (`routeUtils.jsx` y `DriverView.jsx`):**
  * Se implementaron `calculateDistanceMeters`, `getMinDistanceToRouteMeters` y `fetchFastestStreetRoute` (consulta OSRM con `alternatives=true` ordenando por menor duración).
  * El nuevo botón **Simular Desvío + Recálculo** desvía el vehículo ~320 m fuera de la ruta al 35% del trayecto, detecta la salida (> 80 m), calcula la vía más rápida desde el punto desviado y sincroniza el nuevo trazado en vivo hacia Admin y Cliente.
* **Ficha de Producto con Imagen Completa (`ProductDetailModal.jsx`):**
  * Reemplazo de `object-cover` por `object-contain` en marco centrado para mostrar el 100% de la fotografía sin recortes.
* **Checkout sin Escritura Manual de Dirección (`CustomerStorePage.jsx`):**
  * El campo de dirección es estrictamente `readOnly`, retirando atajos fijos; se rellena únicamente presionando **Obtener Ubicación Automática** (GPS + geocodificación inversa Nominatim) o pegando un enlace/coordenadas de Google Maps.
