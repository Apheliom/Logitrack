# PORTADA

<div align="center">

**REPÚBLICA BOLIVARIANA DE VENEZUELA**  
**MINISTERIO DEL PODER POPULAR PARA LA EDUCACIÓN UNIVERSITARIA**  
**[NOMBRE DE LA UNIVERSIDAD / INSTITUTO UNIVERSITARIO]**  
**PROGRAMA / CARRERA: INGENIERÍA DE SISTEMAS — VII SEMESTRE**  
**ASIGNATURA: IMPLANTACIÓN DE SISTEMAS**

<br><br>

# LOGITRACK: SISTEMA WEB DE RASTREO GPS EN TIEMPO REAL Y CONTROL SEGURO DE ENTREGAS A DOMICILIO

*Trabajo Final presentado como requisito académico de la unidad curricular Implantación de Sistemas*

<br><br>

**Autor(es):**  
[Nombre y Apellido — C.I.: V-XX.XXX.XXX]

**Tutor / Docente de la Asignatura:**  
[Nombre del Profesor / Ingeniero]

<br><br>

**Cabudare, Estado Lara — Diciembre de 2026**

</div>

---

# ÍNDICE DE CONTENIDO

1. [PORTADA](#portada)
2. [ÍNDICE DE CONTENIDO](#índice-de-contenido)
3. [INTRODUCCIÓN](#introducción)
4. [CAPÍTULO I: EL PROBLEMA](#capítulo-i-el-problema)
   * [1.1 Planteamiento del Problema](#11-planteamiento-del-problema)
   * [1.2 Objetivos de la Investigación](#12-objetivos-de-la-investigación)
     * [Objetivo General](#objetivo-general)
     * [Objetivos Específicos](#objetivos-específicos)
5. [CAPÍTULO II: MARCO TEÓRICO](#capítulo-ii-marco-térico)
   * [2.1 Bases Teóricas](#21-bases-teóricas)
   * [2.2 Definición de Términos Básicos](#22-definición-de-términos-básicos)
6. [CAPÍTULO III: MARCO LEGAL](#capítulo-iii-marco-legal)
   * [3.1 Bases Legales](#31-bases-legales)
7. [CAPÍTULO IV: MARCO METODOLÓGICO Y FORMULACIÓN DE LA PROPUESTA](#capítulo-iv-marco-metodológico-y-formulación-de-la-propuesta)
   * [4.1 Marco Metodológico](#41-marco-metodológico)
   * [4.2 Diagnóstico y Fundamentación de la Propuesta](#42-diagnóstico-y-fundamentación-de-la-propuesta)
   * [4.3 Diagrama de Flujo de Datos (DFD)](#43-diagrama-de-flujo-de-datos-dfd)
   * [4.4 Diagrama de Casos de Uso](#44-diagrama-de-casos-de-uso)
   * [4.5 Diagrama de Clases](#45-diagrama-de-clases)
   * [4.6 Diagrama de Secuencia](#46-diagrama-de-secuencia)
8. [CAPÍTULO V: CONCLUSIONES Y RECOMENDACIONES](#capítulo-v-conclusiones-y-recomendaciones)
   * [5.1 Conclusiones](#51-conclusiones)
   * [5.2 Recomendaciones](#52-recomendaciones)
9. [REFERENCIAS BIBLIOGRÁFICAS](#referencias-bibliográficas)

---

# INTRODUCCIÓN

La transformación digital del comercio minorista y los servicios de mensajería urbana ha convertido a la logística de **última milla** (*last-mile delivery*) en el eslabón más crítico y costoso de la cadena de suministro. A medida que los consumidores exigen entregas más rápidas, transparentes y confiables, las operaciones tradicionales apoyadas en registros en papel, llamadas telefónicas manuales y confirmaciones informales se muestran incapaces de garantizar trazabilidad operativa ni seguridad frente a fraudes, suplantaciones o reclamos sin sustento probatorio.

En este contexto surge **LogiTrack**, un sistema web integral orientado a la gestión de despachos urbanos, el monitoreo satelital en tiempo real, la optimización heurística de rutas y la auditoría anti-fraude de entregas a domicilio. La plataforma articula de manera síncrona a los tres actores fundamentales del proceso logístico —**Administrador (Central de Despacho)**, **Repartidor (Terminal Móvil)** y **Cliente (Tienda y Rastreo Público)**— sobre una arquitectura web desacoplada (*React 18*, *Node.js / Express*, *Socket.io* y *PostgreSQL / Supabase*).

A diferencia de los rastreadores convencionales limitados a consultar estados estáticos, LogiTrack incorpora mecanismos activos de verificación en cada fase crítica del servicio: (a) validación documental y biométrica (*KYC*) mediante cámara web durante el alta de repartidores; (b) captura georreferenciada exacta del destino desde el GPS del comprador o enlaces de Google Maps; (c) transmisión continua de telemetría GPS desde el hardware móvil sincronizada mediante WebSockets y trazado vial unificado (*OSRM*); (d) bloqueo perimetral anti-fraude basado en la fórmula de Haversine que impide registrar la firma digital de entrega fuera de un radio de 100 metros respecto al domicilio del cliente; y (e) un protocolo forense de disputas que congela trazas históricas y exige retorno supervisado al almacén central cuando un usuario reporta un paquete como no recibido.

El presente documento desarrolla de forma exhaustiva la fundamentación técnica, teórica, jurídica y metodológica de la implantación de LogiTrack, estructurada en cinco capítulos que abarcan desde la formulación del problema y el marco normativo venezolano hasta el modelado formal de datos, casos de uso, clases, secuencias y conclusiones operativas.

---

# CAPÍTULO I: EL PROBLEMA

## 1.1 Planteamiento del Problema

El crecimiento sostenido del comercio electrónico y los envíos locales en áreas metropolitanas como el eje Cabudare–Barquisimeto (Estado Lara, Venezuela) ha incrementado de forma significativa el volumen diario de despachos puerta a puerta. Sin embargo, numerosas micro, pequeñas y medianas empresas distribuidoras continúan ejecutando sus operaciones de entrega con herramientas fragmentadas —mensajería instantánea, hojas de cálculo aisladas y comprobantes físicos impresos— que generan vacíos críticos de control, visibilidad y seguridad operativa.

Durante el análisis operativo del proceso tradicional de distribución urbana se identifican cuatro síntomas fundamentales:

1. **Pérdida de trazabilidad en tiempo real:** Ni la central de despacho ni el cliente final disponen de visibilidad continua sobre la ubicación física del repartidor tras abandonar el almacén, lo que obliga a realizar llamadas constantes, eleva la incertidumbre del receptor e impide reaccionar a tiempo ante retrasos o desvíos injustificados.
2. **Vulnerabilidad ante suplantación y entregas fraudulentas:** Sin un proceso estructurado de verificación de identidad (*Know Your Customer / KYC*) ni validación geográfica en el punto de cierre, un conductor podría marcar órdenes como "Entregadas" de manera remota sin aproximarse al domicilio real del cliente, o consignar firmas digitales apócrifas sin dejar evidencia geoespacial auditable.
3. **Imprecisión en direcciones y secuenciación subóptima de paradas:** Las direcciones descritas únicamente mediante texto ambiguo provocan errores de localización, demoras y recorridos redundantes. Al asignar múltiples pedidos manualmente sin criterios geométricos, se incrementan las distancias recorridas, el consumo de combustible y los tiempos de entrega.
4. **Ausencia de mecanismos periciales ante disputas:** Cuando un destinatario alega no haber recibido un paquete ya marcado como entregado, la empresa carece de un historial cronológico confiable de coordenadas previas (*breadcrumbs*), identidad del receptor y canal de alerta inmediata para instruir el retorno del vehículo a sede y recabar información de respaldo.

De mantenerse esta situación sin intervención tecnológica, las organizaciones de reparto enfrentan pérdidas económicas directas por mercancía extraviada, deterioro de la reputación comercial frente a sus clientes, altos costos operativos por rutas ineficientes e imposibilidad jurídica de demostrar o auditar la veracidad de una entrega. En consecuencia, resulta imperativo implantar una plataforma web unificada que integre telemetría GPS móvil real, optimización algorítmica de rutas, verificación biométrica de conductores y controles perimetrales anti-fraude para la validación digital de entregas.

## 1.2 Objetivos de la Investigación

### Objetivo General
Implantar un sistema web integral de gestión logística, rastreo GPS en tiempo real y auditoría anti-fraude de entregas a domicilio (**LogiTrack**) para optimizar la trazabilidad operativa, la planificación de rutas y la confiabilidad en la comprobación digital de envíos.

### Objetivos Específicos
1. **Diagnosticar** las deficiencias de trazabilidad, georreferenciación, verificación de identidad y validación de entregas presentes en el ciclo de distribución urbana de última milla.
2. **Diseñar** la arquitectura cliente-servidor orientada a eventos y el modelo relacional de base de datos en PostgreSQL que soporte la persistencia de usuarios, conductores, órdenes, historial de ubicaciones GPS, rutas optimizadas y auditoría de disputas.
3. **Implementar** los módulos operativos diferenciados por rol (`ADMIN`, `DRIVER`, `CLIENT`), integrando registro con verificación facial/documental (*KYC WebRTC*), captura de coordenadas desde Google Maps o GPS móvil, optimización heurística de rutas (*2-opt*), sincronización vial compartida (*OSRM* + *Socket.io*) y validación perimetral por geocerca (radio ≤ 100 metros vía fórmula de Haversine) previa a la firma digital.
4. **Validar e implantar** el sistema en entorno productivo contenedorizado y de despliegue continuo en nube, comprobando la sincronización en tiempo real entre los terminales de repartidor, cliente y administrador mediante pruebas funcionales y simulación determinista controlada en campus.

---

# CAPÍTULO II: MARCO TEÓRICO

## 2.1 Bases Teóricas

### 2.1.1 Logística de Última Milla y Sistemas de Gestión de Flotas
La logística de **última milla** comprende la fase final del proceso de distribución desde un centro de acopio o almacén central hasta la puerta del consumidor final. Según la literatura especializada en gestión de cadenas de suministro, esta etapa concentra las mayores fricciones operativas debido a la dispersión geográfica de los destinos, las restricciones del tráfico urbano y la necesidad de interacción presencial con el receptor. Los **Sistemas de Gestión de Flotas y Despacho (*Fleet Management Systems*)** resuelven estas limitaciones integrando el registro centralizado de órdenes con el monitoreo telemático de unidades móviles, permitiendo medir indicadores clave de desempeño (*KPIs*) como tasa de cumplimiento, distancia promedio por parada y calificación del servicio.

### 2.1.2 Sistemas de Información Geográfica (SIG), Geolocalización Web y Geocercas
Un **Sistema de Información Geográfica (SIG)** permite capturar, almacenar, analizar y visualizar datos vinculados a coordenadas espaciales de latitud y longitud bajo el sistema geodésico mundial **WGS 84**. En el entorno web moderno, la **W3C Geolocation API** (`navigator.geolocation.watchPosition` y `getCurrentPosition`) posibilita acceder con consentimiento expreso del usuario al receptor GPS/A-GPS de dispositivos móviles, emitiendo lecturas continuas con alta precisión (`enableHighAccuracy: true`).

Para visualizar cartografía libre sin dependencias propietarias restrictivas, el uso de **Leaflet** combinado con teselas de **OpenStreetMap** y el motor de enrutamiento **OSRM (*Open Source Routing Machine*)** permite trazar polilíneas fieles a la red vial existente. Asimismo, el control espacial de entregas se fundamenta en el concepto de **geocerca (*geofence*)**, definida como un perímetro virtual alrededor de un punto geográfico objetivo. Para determinar con exactitud la distancia superficial entre la posición actual del repartidor $(\varphi_1, \lambda_1)$ y el punto de entrega $(\varphi_2, \lambda_2)$ sobre la esfera terrestre de radio $R = 6\,371\,\text{km}$, se emplea la **fórmula de Haversine**:

$$a = \sin^2\left(\frac{\Delta\varphi}{2}\right) + \cos(\varphi_1)\cdot\cos(\varphi_2)\cdot\sin^2\left(\frac{\Delta\lambda}{2}\right)$$

$$d = 2 \cdot R \cdot \operatorname{atan2}\left(\sqrt{a}, \sqrt{1-a}\right)$$

Al evaluar si $d \le 100\,\text{m}$, el sistema verifica de forma matemática e inviolable que el dispositivo del conductor se encuentra físicamente en las inmediaciones del domicilio antes de habilitar la captura de la prueba digital de entrega.

### 2.1.3 Optimización Combinatoria de Rutas (TSP y Heurística 2-opt)
El ordenamiento óptimo de $n$ paradas de entrega partiendo desde un depósito central corresponde a una variante del clásico **Problema del Agente Viajero (*Traveling Salesperson Problem — TSP*)**, problema clasificado en complejidad computacional como *NP-hard*. Dado que la evaluación exhaustiva de todas las permutaciones posibles crece factorialmente ($O(n!)$), los sistemas logísticos en tiempo real aplican algoritmos heurísticos constructivos y de mejora local.

LogiTrack implementa en el servicio `server/src/services/routeOptimizer.js` una estrategia híbrida en dos fases:
1. **Construcción inicial por Vecino Más Cercano (*Nearest Neighbor*):** Selecciona iterativamente la parada no visitada con menor distancia Haversine respecto al nodo actual.
2. **Refinamiento iterativo por intercambio *2-opt*:** Evalúa pares de aristas $(i, k)$ en la ruta e invierte subsegmentos cuando la nueva permutación reduce estrictamente la distancia total acumulada, convergiendo en milisegundos hacia soluciones altamente eficientes para flotas urbanas.

### 2.1.4 Comunicación Bidireccional Orientada a Eventos (*WebSockets*)
El modelo tradicional HTTP petición-respuesta resulta ineficiente para telemetría en vivo debido a la sobrecarga de encabezados repetitivos en esquemas de consulta periódica (*polling*). El protocolo **WebSocket (RFC 6455)** establece un canal TCP persistente y bidireccional (*full-duplex*) sobre una única conexión inicial. Mediante **Socket.io**, el servidor y los navegadores intercambian eventos con latencia subsegundo y segmentación lógica por **salas (*rooms*)** —como salas aisladas `tracking_<guía>` para cada comprador—, asegurando que el mapa del cliente, del administrador y del repartidor permanezcan sincronizados ante cada pulso GPS o cambio de ruta.

### 2.1.5 Verificación de Identidad (*KYC*), WebRTC y Prueba Digital de Entrega (*POD*)
El proceso **KYC (*Know Your Customer*)** constituye un estándar de diligencia debida para validar la identidad real de quienes operan dentro de una plataforma transaccional. Aprovechando la API nativa **WebRTC (`navigator.mediaDevices.getUserMedia`)** y renderizado en `<canvas>`, el sistema captura en directo evidencia fotográfica del rostro del repartidor y su documento de identidad sin depender de aplicaciones nativas externas, permitiendo al administrador ejecutar un cotejo visual pericial antes de certificar al conductor.

Complementariamente, la **Prueba Digital de Entrega (*Proof of Delivery — POD*)** reemplaza el acuse en papel por un registro electrónico estructurado que combina firma autógrafa digitalizada en trazo vectorial sobre lienzo HTML5, marca de tiempo (*timestamp*), vínculo de receptor y confirmación posterior por parte del comprador, generando trazabilidad integral ante auditorías.

### 2.1.6 Arquitectura Web Desacoplada y Seguridad Basada en Roles (RBAC)
La arquitectura separa limpiamente la capa de presentación reactiva (*Single Page Application* construida con **React** y **Tailwind CSS**), la capa de lógica de negocio y tiempo real (**Node.js / Express + Socket.io**) y la capa de persistencia relacional-documental (**PostgreSQL** con soporte híbrido de columnas estructuradas y objetos semiestructurados **`JSONB`**). El control de acceso se rige por **RBAC (*Role-Based Access Control*)** respaldado por tokens firmados **JWT (*JSON Web Tokens*, RFC 7519)** y almacenamiento seguro de contraseñas mediante derivación adaptativa **bcrypt** (`bcryptjs`).

---

## 2.2 Definición de Términos Básicos

* **API REST (*Representational State Transfer*):** Estilo arquitectónico para servicios web que expone recursos del sistema mediante rutas HTTP semánticas (`GET`, `POST`, `PATCH`, `PUT`) e intercambio de carga útil en formato JSON.
* **Base64:** Esquema de codificación binaria a texto ASCII utilizado para serializar y almacenar trazos de firma digital y fotografías KYC capturadas desde `<canvas>`.
* **Breadcrumbs (Migas de Pan GPS):** Registro secuencial de las últimas coordenadas geográficas recientes reportadas por un repartidor (`recent_breadcrumbs` e historial cronológico), útiles para reconstruir su desplazamiento real.
* **Geocerca (*Geofence*):** Perímetro virtual calculado geodésicamente alrededor de un punto geográfico (en LogiTrack, radio máximo de 100 metros respecto al punto de entrega).
* **Fórmula de Haversine:** Ecuación trigonométrica esférica empleada para calcular distancias precisas entre pares de coordenadas latitud/longitud sobre la curvatura terrestre.
* **Heurística 2-opt:** Algoritmo de optimización local que elimina cruces y reduce la longitud total de una ruta de reparto invirtiendo pares de segmentos.
* **JSONB (*Binary JSON*):** Tipo de dato nativo de PostgreSQL que almacena estructuras JSON en formato binario indexable (índices GIN), utilizado para guardar ítems de pedidos, trazos GeoJSON de rutas y rastros forenses de disputas.
* **JWT (*JSON Web Token*):** Estándar compacto y autocontenido firmado criptográficamente (`HS256`) para autenticar sesiones de usuario y transportar su rol e identificador sin mantener estado de sesión en servidor.
* **KYC (*Know Your Customer*):** Proceso de verificación de identidad basado en captura de documento oficial y fotografía biométrica facial.
* **Leaflet:** Biblioteca JavaScript ligera de código abierto para la construcción de mapas interactivos en navegadores web sobre capas de OpenStreetMap.
* **OSRM (*Open Source Routing Machine*):** Motor de enrutamiento de alto rendimiento basado en datos de OpenStreetMap que calcula trayectorias reales sobre la red vial entre coordenadas.
* **POD (*Proof of Delivery*):** Evidencia electrónica verificable que acredita la entrega de un envío al destinatario (firma digital, fecha/hora, coordenadas y feedback del cliente).
* **RBAC (*Role-Based Access Control*):** Modelo de autorización que restringe operaciones y vistas según el rol asignado al usuario (`ADMIN`, `DRIVER`, `CLIENT`).
* **Telemetría GPS:** Transmisión automatizada y continua de coordenadas satelitales y estado operativo desde el dispositivo remoto hacia la central de monitoreo.
* **WebRTC (`getUserMedia`):** Conjunto de interfaces web que permiten capturar flujos de cámara y video directamente desde el navegador para verificación biométrica KYC.
* **WebSockets:** Protocolo de comunicación persistente de doble vía que habilita actualizaciones instantáneas en vivo entre servidor y clientes web.

---

# CAPÍTULO III: MARCO LEGAL

## 3.1 Bases Legales

El diseño, almacenamiento de información biométrica/geoespacial, validación de firmas digitales y control antifraude de **LogiTrack** se encuentran fundamentados en el ordenamiento jurídico vigente de la **República Bolivariana de Venezuela**:

### 3.1.1 Constitución de la República Bolivariana de Venezuela (CRBV, Gaceta Oficial N° 5.453 Extraordinario, 2000)

* **Artículo 60 (Protección de la privacidad y limitación al uso de la informática):** Consagra el derecho de toda persona a la protección de su honor, vida privada, intimidad, propia imagen, confidencialidad y reputación, estableciendo expresamente que *"la ley limitará el uso de la informática para garantizar el honor y la intimidad personal y familiar de los ciudadanos y ciudadanas y el pleno ejercicio de sus derechos"*.
  * *Aplicación en LogiTrack:* Sustenta el resguardo restringido bajo autenticación JWT y RBAC de los datos sensibles recopilados por la plataforma, tales como fotografías biométricas KYC, cédulas de identidad, historial de ubicación de los repartidores y coordenadas domiciliarias de los clientes.
* **Artículo 110 (Interés público de la ciencia, la tecnología y la innovación):** Reconoce la ciencia, la tecnología, el conocimiento, la innovación y los servicios de información como instrumentos fundamentales para el desarrollo económico, social y político del país.
  * *Aplicación en LogiTrack:* Respalda la implantación de software de arquitectura moderna con estándares abiertos (*PostgreSQL*, *OpenStreetMap*, *Node.js*) orientado a modernizar el sector productivo de transporte y logística regional.
* **Artículo 117 (Derechos de los consumidores y calidad de los servicios):** Garantiza el derecho de todas las personas a disponer de bienes y servicios de calidad, a una información adecuada y no engañosa, y a mecanismos de defensa y resarcimiento ante vulneraciones.
  * *Aplicación en LogiTrack:* Fundamenta el módulo de seguimiento público transparente, la confirmación de recepción por el comprador (`SELF`, `THIRD_PARTY`, `NOT_RECEIVED`) y el protocolo de alertas rojas para responder oportunamente ante entregas inconformes.

### 3.1.2 Decreto con Fuerza de Ley sobre Mensajes de Datos y Firmas Electrónicas (Gaceta Oficial N° 37.148, 28 de febrero de 2001)

* **Artículos 1 y 4 (Objeto y eficacia probatoria de los mensajes de datos):** Reconocen la eficacia y valor jurídico de la firma electrónica y los mensajes de datos, otorgando a estos últimos la misma eficacia probatoria que la ley confiere a los documentos escritos.
* **Artículo 6 (Cumplimiento de formalidades y firma autógrafa):** Establece que cuando la ley exija firma autógrafa, dicho requisito queda satisfecho si el mensaje de datos tiene asociada una firma electrónica que cumpla los extremos legales.
* **Artículos 16, 17 y 18 (Validez de la firma electrónica y sana crítica):** Disponen que la firma electrónica que permita vincular al signatario con el mensaje de datos y atribuir su autoría posee la misma validez y eficacia probatoria que la firma manuscrita, valorada por el juez bajo reglas de sana crítica considerando la confiabilidad de emisión, conservación e integridad (y otorgando presunciones reforzadas cuando medie certificación ante Proveedores de Servicios de Certificación autorizados).
  * *Aplicación en LogiTrack:* Da sustento jurídico al módulo **Proof of Delivery (POD)** y su bitácora inmutable de auditoría (`order_status_logs`), donde cada firma digital en `<canvas>` queda vinculada de forma indivisible al identificador de la orden, marca temporal, validación perimetral por geocerca (≤ 100 m) y ratificación posterior del receptor.

### 3.1.3 Ley Especial contra los Delitos Informáticos (Gaceta Oficial N° 37.313, 30 de octubre de 2001)

* **Artículo 1 (Objeto):** Protege integralmente los sistemas que utilizan tecnologías de información y sanciona los delitos cometidos contra dichos sistemas o mediante su uso.
* **Artículo 6 (Acceso Indebido):** Tipifica el acceso, interceptación o uso sin autorización —o excediendo la obtenida— de sistemas de tecnologías de información.
  * *Aplicación en LogiTrack:* Justifica la prohibición estricta de autorregistro de cuentas administrativas (`403 Forbidden` en `authController.js`), el cifrado de contraseñas con *bcrypt*, y el middleware `auth.js` (`verifyToken` y `requireRole`).
* **Artículo 12 (Falsificación de Documentos) y Artículo 14 (Fraude Informático):** Sancionan respectivamente la creación, alteración o supresión fraudulenta de documentos/datos incorporados en sistemas informáticos y la inserción de instrucciones falsas para obtener provecho ilícito en perjuicio ajeno.
  * *Aplicación en LogiTrack:* Fundamenta las barreras preventivas del sistema: bloqueo de simulación GPS cuando existe una orden disputada, restricción de entrega digital por geocerca Haversine (imposibilitando simular entregas remotas) y conservación automática de las últimas 30 coordenadas previas (`dispute_trail`) como evidencia pericial ante presuntas firmas falsificadas.

---

# CAPÍTULO IV: MARCO METODOLÓGICO Y FORMULACIÓN DE LA PROPUESTA

## 4.1 Marco Metodológico

### 4.1.1 Tipo y Diseño de Investigación
El estudio se enmarca en la modalidad de **Proyecto Factible** apoyado en una investigación **aplicada y tecnológica**, orientada a resolver una problemática logística real mediante el diseño, construcción e implantación de un sistema de información operativo. Su diseño es de tipo **no experimental / evolutivo en laboratorio y campo**, evaluando el comportamiento funcional del software tanto mediante telemetría física de dispositivos móviles en red celular como mediante pruebas controladas en campus universitario.

### 4.1.2 Metodología de Desarrollo e Implantación
Para la ejecución del proyecto se adoptó un **enfoque Ágil Incremental orientado a Implantación Continua**, estructurado en cinco fases iterativas:

1. **Fase I — Análisis y Levantamiento de Requisitos:** Definición de actores (`ADMIN`, `DRIVER`, `CLIENT`), matriz de riesgos operativos (fraude por entrega remota, suplantación de conductor, pérdida de trazo GPS) y reglas de negocio.
2. **Fase II — Arquitectura e Ingeniería de Datos:** Modelado relacional normalizado en PostgreSQL (`schema.sql`), definición de índices B-Tree, parciales y GIN sobre `JSONB`, y diseño del contrato API REST + eventos WebSocket.
3. **Fase III — Construcción Modular:**
   * *Backend:* Servidor unificado en **Node.js v20+ / Express 4.19.2**, **Socket.io 4.7.5**, driver `pg 8.11.5`, autenticación `jsonwebtoken 9.0.2` y `bcryptjs 2.4.3`, servicio de optimización `2-opt` (`routeOptimizer.js`) y auto-migración idempotente en `server/src/config/db.js`.
   * *Frontend:* SPA desarrollada con **React 18.3.1**, **Vite 5.2.11**, **Tailwind CSS 3.4.3**, **React Router 6.23.0**, **Leaflet 1.9.4 / React-Leaflet 4.2.1**, **Lucide React 0.378.0** y módulo unificado de rutas viales `client/src/utils/routeUtils.jsx`.
4. **Fase IV — Pruebas de Integración y Control Anti-Fraude:** Auditoría de endpoints, validación de permisos RBAC, verificación de compresión biométrica WebRTC (`KYCCaptureModal.jsx`), validación de cálculo Haversine (≤ 100 m), pruebas de propagación por salas `tracking_*` y validación del empaquetado de producción (`npm run build` con 1,593 módulos compilados sin errores).
5. **Fase V — Implantación y Despliegue:** Empaquetado dual mediante contenedorización **Docker Compose** (PostgreSQL 15 + API Node + Nginx) y despliegue unificado *single-origin* en **Render** conectado a **Supabase PostgreSQL**.

### 4.1.3 Especificaciones de Infraestructura y Pila Tecnológica Verificada

| Capa del Sistema | Tecnología / Herramienta | Versión / Estándar | Responsabilidad Principal |
| :--- | :--- | :--- | :--- |
| **Interfaz Web (SPA)** | React + Vite + Tailwind CSS | `18.3.1` / `5.2.11` / `3.4.3` | Vistas diferenciadas por rol, firma en `<canvas>` y captura biométrica WebRTC |
| **Cartografía y Enrutamiento** | Leaflet + OpenStreetMap + OSRM | `1.9.4` / REST GeoJSON | Renderizado interactivo, migas de pan y cálculo unificado de rutas viales |
| **Tiempo Real** | Socket.io / Socket.io-client | `4.7.5` | Streaming bidireccional de GPS, alertas de disputa y rutas sincronizadas |
| **Backend API** | Node.js + Express + `pg` | Express `4.19.2` / `pg 8.11.5` | Controladores REST, cálculo 2-opt, auditoría y servicio estático de `client/dist` |
| **Seguridad** | JWT + `bcryptjs` | `9.0.2` / `2.4.3` | Emisión de tokens `HS256`, hashing salado (10 rondas) y middleware RBAC |
| **Persistencia** | PostgreSQL / Supabase | PostgreSQL `15+` | Almacenamiento relacional, tipos `UUID`, `NUMERIC(10,7)` y columnas `JSONB` |
| **Despliegue** | Render (`render.yaml`) & Docker | Node Web Service / Compose | Ejecución productiva SSL con PostgreSQL administrado en nube |

---

## 4.2 Diagnóstico y Fundamentación de la Propuesta

El diagnóstico técnico realizado sobre el flujo de última milla evidenció que las soluciones parciales (como mapas estáticos o simples formularios de estado) fallan cuando se ejecutan en condiciones reales de campo, donde los conductores usan teléfonos móviles en movimiento y los clientes requieren certeza absoluta de quién y dónde entregó su compra.

La propuesta **LogiTrack** se fundamenta en cuatro pilares arquitectónicos verificables:

1. **Integridad de Identidad desde el Alta (KYC WebRTC + RBAC Estricto):** El endpoint de registro impide la creación de cuentas administrativas y exige al postulante de rol `DRIVER` capturar en directo su selfie facial y cédula (anverso/reverso) mediante `KYCCaptureModal.jsx`. Dichos expedientes quedan en estado `PENDING` hasta que el Administrador efectúa el cotejo lado a lado en `AdminDriversPage.jsx`.
2. **Telemetría Hardware-Real y Trazado Vial Unificado:** El terminal del repartidor (`DriverView.jsx`) exige permiso de geolocalización móvil mediante modal bloqueante, emitiendo continuamente lecturas reales por WebSocket y REST, persistidas tanto en la tabla histórica `driver_location_history` como en la cola JSONB `recent_breadcrumbs` de la tabla `drivers`. Para evitar discrepancias cartográficas entre vistas, `routeUtils.jsx` actúa como fuente única compartida entre Repartidor, Administrador (`LiveFleetMap.jsx`) y Cliente (`PublicTrackingPage.jsx`), sincronizando las rutas por calles OSRM mediante el canal `driver:send_route`.
3. **Geolocalización Exacta del Comprador y Simulación Determinista para Defensa:** En `CustomerStorePage.jsx`, el comprador puede fijar su punto de entrega capturando el GPS actual de su teléfono o pegando un enlace de Google Maps (`maps.google.com`, `goo.gl`, o pares `lat, lng`). Asimismo, para demostraciones en aula sin desplazamiento físico, el conductor regular dispone de un simulador por pedido específico que parte exactamente del Almacén Central (`10.0305, -69.2635`), sigue calles reales hasta el destino y permanece estacionado en el punto bloqueando sobrescrituras del sensor físico (`simModeRef`).
4. **Control Perimetral Anti-Fraude y Protocolo Forense de Disputas:** El cierre de entrega (`DELIVERED`) está condicionado en el cliente a una distancia Haversine $d \le 100\,\text{m}$ respecto a `(dest_lat, dest_lng)`, desplegando un bloqueo modal pericial si el repartidor se encuentra fuera de rango. Adicionalmente, si el cliente marca la entrega como **NO RECIBIDA** en `PublicTrackingPage.jsx`, el servidor captura los últimos 30 puntos GPS (`dispute_trail`), congela las coordenadas de disputa, emite la alarma `alert:delivery_dispute` en tiempo real al Administrador y a toda la flota (habilitando reportes de apoyo entre pares en `dispute_peer_tips`), inhabilita permanentemente el simulador para ese conductor y le exige confirmar acuse de retorno al almacén bajo GPS real.

---

## 4.3 Diagrama de Flujo de Datos (DFD)

### 4.3.1 DFD Nivel 0 — Diagrama de Contexto

```mermaid
flowchart LR
    C["Cliente (Comprador y Receptor)"]
    R["Repartidor (Dispositivo Movil GPS)"]
    A["Administrador (Central de Despacho)"]
    EXT["Servicios Externos (OSRM / OpenStreetMap)"]
    SYS(("Sistema LogiTrack"))

    C -->|"Registro, Pedido con GPS/Maps, Confirmacion POD y Disputas"| SYS
    SYS -->|"Guia de Rastreo, Mapa en Vivo, Coordenadas de Chofer"| C

    R -->|"Registro KYC WebRTC, Pulsos GPS Hardware, Ruta Activa, Firma POD"| SYS
    SYS -->|"Pedidos Libres/Asignados, Alerta de Disputa, Bloqueo Geocerca"| R

    A -->|"Dictamen KYC, Creacion/Optimizacion 2-opt, Edicion de Flota"| SYS
    SYS -->|"Mapa Flota Tiempo Real, Alertas Rojas, Analiticas y Auditoria"| A

    SYS -->|"Consulta de Rutas Viales y Teselas"| EXT
    EXT -->|"Geometria GeoJSON y Capas Cartograficas"| SYS
```

### 4.3.2 DFD Nivel 1 — Descomposición Funcional y Almacenes de Datos

```mermaid
flowchart TD
    C["Cliente"]
    R["Repartidor"]
    A["Administrador"]

    P1["1.0 Autenticacion RBAC y Auditoria KYC"]
    P2["2.0 Gestion de Pedidos y Georreferenciacion"]
    P3["3.0 Optimizacion 2-opt y Enrutamiento Unificado"]
    P4["4.0 Telemetria GPS WebSocket y Geocerca 100m"]
    P5["5.0 Protocolo Forense de Disputas y Notificaciones"]

    D1[("D1: users")]
    D2[("D2: drivers")]
    D3[("D3: orders")]
    D4[("D4: driver_location_history")]
    D5[("D5: delivery_routes")]
    D6[("D6: order_status_logs")]
    D7[("D7: dispute_peer_tips & system_notifications")]

    R -->|"Credenciales + Selfie/Cedula WebRTC"| P1
    A -->|"Aprobacion/Rechazo KYC"| P1
    P1 <-->|"Lectura/Escritura de Perfiles y Tokens"| D1
    P1 <-->|"Expedientes KYC y Vehiculo"| D2

    C -->|"Carrito + Pin GPS o Enlace Maps"| P2
    R -->|"Reclamo de Pedido y Firma Digital POD"| P2
    P2 <-->|"CRUD Ordenes y Estado"| D3
    P2 -->|"Registro Cronologico de Estados"| D6

    A -->|"Solicitud de Optimizacion 2-opt"| P3
    P3 <-->|"Lectura Ordenes/Chofer y Guardado GeoJSON"| D5
    P3 -->|"Sincronizacion de Ruta Activa"| R
    P3 -->|"Ruta Unificada en Mapa"| C

    R -->|"Coordenadas GPS Hardware/Simuladas"| P4
    P4 -->|"Actualiza current_lat/lng y recent_breadcrumbs"| D2
    P4 -->|"Inserta Traza Historica"| D4
    P4 -->|"Valida Distancia <= 100m"| P2
    P4 -->|"Posicion y Ruta en Vivo"| A
    P4 -->|"Posicion en Vivo por Sala Tracking"| C

    C -->|"Reporte No Recibido"| P5
    D4 -->|"Ultimos 30 Puntos de Trayectoria"| P5
    P5 -->|"Congela dispute_trail e is_disputed"| D3
    P5 <-->|"Tips de Pares y Alertas"| D7
    P5 -->|"Alarma Roja y Bloqueo de Simulador"| R
    P5 -->|"Panel de Crisis y Rastro Forense"| A
```

---

## 4.4 Diagrama de Casos de Uso

```mermaid
flowchart LR
    C["Actor: Cliente"]
    R["Actor: Repartidor"]
    A["Actor: Administrador"]

    subgraph SG["Sistema Web LogiTrack"]
        UC1["CU-01: Registrarse e Iniciar Sesion (RBAC)"]
        UC2["CU-02: Capturar Selfie y Cedula KYC (WebRTC)"]
        UC3["CU-03: Crear Pedido con GPS o Enlace Google Maps"]
        UC4["CU-04: Consultar Rastreo Publico en Tiempo Real"]
        UC5["CU-05: Confirmar Entrega o Reportar Disputa"]
        UC6["CU-06: Tomar Pedidos Libres e Iniciar Ruta"]
        UC7["CU-07: Emitir Telemetria GPS Real y Ruta Activa"]
        UC8["CU-08: Simular Recorrido Determinista Almacen-Destino"]
        UC9["CU-09: Validar Geocerca 100m y Recoger Firma POD"]
        UC10["CU-10: Confirmar Retorno a Base y Enviar Aporte"]
        UC11["CU-11: Auditar y Aprobar/Rechazar KYC"]
        UC12["CU-12: Optimizar Rutas con Algoritmo 2-opt"]
        UC13["CU-13: Monitorear Flota y Rastro Forense en Vivo"]
        UC14["CU-14: Consultar Analiticas de Rendimiento"]
    end

    C --> UC1
    C --> UC3
    C --> UC4
    C --> UC5

    R --> UC1
    R --> UC2
    R --> UC6
    R --> UC7
    R --> UC8
    R --> UC9
    R --> UC10

    A --> UC1
    A --> UC11
    A --> UC12
    A --> UC13
    A --> UC14
```

---

## 4.5 Diagrama de Clases

El siguiente diagrama de clases representa las entidades de persistencia del modelo de dominio, los servicios algorítmicos del servidor y los módulos de comunicación y enrutamiento del cliente implementados en el repositorio:

```mermaid
classDiagram
    class User {
        +UUID id
        +String email
        +String password_hash
        +String full_name
        +String role
        +String phone
        +Boolean is_active
        +String kyc_status
        +Text kyc_document_front
        +Text kyc_document_back
        +Text kyc_selfie
        +register()
        +login()
        +getMe()
        +submitKYC()
    }

    class Driver {
        +UUID id
        +UUID user_id
        +String vehicle_type
        +String license_plate
        +Numeric current_lat
        +Numeric current_lng
        +Boolean is_available
        +String status
        +JSONB recent_breadcrumbs
        +String kyc_status
        +updateDriverLocation()
        +updateDriverStatus()
        +reviewDriverKYC()
    }

    class Order {
        +UUID id
        +String tracking_number
        +String client_name
        +String client_phone
        +Text delivery_address
        +Numeric dest_lat
        +Numeric dest_lng
        +String priority
        +String status
        +UUID assigned_driver_id
        +Text signature_data
        +Numeric total_amount
        +JSONB order_items
        +Boolean is_disputed
        +JSONB dispute_trail
        +Boolean driver_return_ack
        +createOrder()
        +claimOrder()
        +updateOrderStatus()
        +getOrderByTracking()
        +submitOrderFeedback()
        +acknowledgeReturnOrder()
    }

    class DeliveryRoute {
        +UUID id
        +UUID driver_id
        +String route_name
        +JSONB ordered_order_ids
        +JSONB route_geojson
        +Numeric total_distance_km
        +Numeric estimated_duration_min
        +String status
        +optimizeRouteForDriver()
        +getActiveRoutes()
    }

    class DriverLocationHistory {
        +UUID id
        +UUID driver_id
        +Numeric lat
        +Numeric lng
        +Timestamptz recorded_at
        +getDriverLocationHistory()
    }

    class OrderStatusLog {
        +UUID id
        +UUID order_id
        +String previous_status
        +String new_status
        +UUID changed_by
        +Text notes
        +Timestamptz created_at
    }

    class DisputePeerTip {
        +UUID id
        +UUID order_id
        +UUID driver_id
        +String driver_name
        +Text tip_text
        +submitDisputePeerTip()
        +getDisputePeerTips()
    }

    class SystemNotification {
        +UUID id
        +UUID user_id
        +String role_target
        +String title
        +Text message
        +String type
        +Boolean is_read
        +markNotificationAsRead()
    }

    class RouteOptimizerService {
        +calculateHaversineDistance(lat1, lon1, lat2, lon2)
        +optimizeStopsWith2Opt(stops, startPoint)
    }

    class RouteUtilsClient {
        +Object WAREHOUSE
        +fetchStreetRoutePoints(points)
        +samplePathPoints(rawCoords, origin, dest)
        +useUnifiedRoute(points, overrideRoute)
    }

    User "1" --> "0..1" Driver : posee perfil
    Driver "1" --> "0..*" Order : entrega
    Driver "1" --> "0..*" DeliveryRoute : ejecuta
    Driver "1" --> "0..*" DriverLocationHistory : registra
    Order "1" --> "1..*" OrderStatusLog : audita
    Order "1" --> "0..*" DisputePeerTip : recibe aportes
    User "1" --> "0..*" SystemNotification : recibe
    DeliveryRoute ..> RouteOptimizerService : optimizada por
    Driver ..> RouteUtilsClient : sincroniza trazo en UI
```

---

## 4.6 Diagrama de Secuencia

A continuación se ilustra la secuencia de interacciones en tiempo real desde la emisión de un pedido georreferenciado hasta el control de geocerca, firma digital y activación eventual de auditoría forense:

```mermaid
sequenceDiagram
    autonumber
    actor CL as "Cliente"
    actor RP as "Repartidor (Movil)"
    actor AD as "Administrador"
    participant API as "Backend Node/Express + Socket.io"
    participant OSRM as "OSRM Street Engine"
    participant DB as "PostgreSQL / Supabase"

    CL->>API: "POST /api/orders (GPS o Pin Maps + Carrito)"
    API->>DB: "INSERT orders (PENDING) + order_status_logs"
    API-->>AD: "Socket emit order:created"
    API-->>CL: "Retorna tracking_number (TRK-...)"

    RP->>API: "PATCH /api/orders/:id/claim"
    API->>DB: "UPDATE orders (ASSIGNED, assigned_driver_id)"
    API-->>CL: "Socket tracking:order_update"
    API-->>AD: "Socket order:updated"

    RP->>OSRM: "fetchStreetRoutePoints(Origen -> Destino)"
    OSRM-->>RP: "Geometria GeoJSON de calles reales"
    RP->>API: "Socket driver:send_route (route_path unificado)"
    API-->>AD: "Socket telemetry:driver_route"
    API-->>CL: "Socket tracking:driver_route"

    loop "Telemetria GPS Continua"
        RP->>API: "Socket driver:send_gps + POST /drivers/:id/location"
        API->>DB: "UPDATE drivers.recent_breadcrumbs + INSERT driver_location_history"
        API-->>AD: "Socket telemetry:driver_location"
        API-->>CL: "Socket tracking:driver_coords"
    end

    RP->>RP: "Validar Haversine(conductor, destino) <= 100m"
    alt "Distancia > 100m"
        RP-->>RP: "Bloquea firma y muestra Modal de Geocerca Anti-Fraude"
    else "Distancia <= 100m"
        RP->>API: "PATCH /api/orders/:id/status (DELIVERED + signature_data)"
        API->>DB: "UPDATE orders + INSERT order_status_logs"
        API-->>CL: "Socket tracking:order_update (Solicitud de POD)"
    end

    opt "Cliente Reporta No Recibido"
        CL->>API: "POST /api/orders/track/:tracking/feedback (NOT_RECEIVED)"
        API->>DB: "SELECT ultimos 30 pts driver_location_history + UPDATE is_disputed"
        API-->>AD: "Socket alert:delivery_dispute + Rastro Forense"
        API-->>RP: "Socket alert:delivery_dispute (Alarma + Bloqueo Simulador)"
        RP->>API: "POST /api/orders/:id/ack-return (Retorno bajo GPS real)"
    end
```

---

# CAPÍTULO V: CONCLUSIONES Y RECOMENDACIONES

## 5.1 Conclusiones

1. **Trazabilidad Unificada y Eliminación de Asimetría Informativa:** La integración de la API de Geolocalización Web con canales WebSocket persistentes (`Socket.io`) y almacenamiento histórico en PostgreSQL (`driver_location_history` y `recent_breadcrumbs`) permitió erradicar la opacidad logística en ruta. Al centralizar el trazado vial en `routeUtils.jsx` y sincronizarlo vía `driver:send_route`, el Repartidor, el Administrador y el Cliente observan exactamente la misma ruta geométrica y coordenadas reales sin discrepancias visuales.
2. **Eficacia de los Controles Preventivos Anti-Fraude y Biométricos:** La incorporación de verificación documental y facial mediante WebRTC (`KYCCaptureModal.jsx`), el bloqueo estricto de autoprovisión de privilegios administrativos (`ADMIN`), y la restricción perimetral basada en la fórmula de Haversine ($d \le 100\,\text{m}$) en `DriverView.jsx` establecen barreras técnicas concretas contra la suplantación de identidad y el cierre fraudulento de pedidos desde ubicaciones remotas.
3. **Capacidad Pericial ante Disputas y Optimización Operativa:** El algoritmo híbrido *Nearest Neighbor + 2-opt* resuelve la secuenciación de paradas desde el Almacén Central en Cabudare, mientras que el protocolo de disputas "NO ENTREGADO" automatiza la captura de las últimas 30 lecturas satelitales previas al incidente, bloquea cualquier modo de simulación para el conductor involucrado y habilita canales colaborativos de alerta entre pares y retorno verificado.
4. **Factibilidad de Implantación Productiva:** La compilación limpia de la aplicación cliente mediante Vite (`1,593` módulos validados) junto con la arquitectura *single-origin* desplegable en Render y Docker Compose respaldada por Supabase PostgreSQL demuestra la viabilidad técnica, operativa y económica del sistema para entornos comerciales reales.

## 5.2 Recomendaciones

1. **Integración de Reconocimiento Biométrico Automatizado y Certificación PSC:** Aunque el sistema captura en directo la selfie facial y cédula para cotejo administrativo manual, se recomienda incorporar en fases posteriores modelos de comparación facial automatizada (*Face Matching* / prueba de vida activa) y sellado criptográfico ante un Proveedor de Servicios de Certificación acreditado en el marco de la Ley sobre Mensajes de Datos y Firmas Electrónicas.
2. **Empaquetado PWA o Servicio Nativo para Telemetría en Segundo Plano:** Dado que los navegadores móviles restringen temporalmente `watchPosition` cuando la pantalla del dispositivo se bloquea o cambia de aplicación, se sugiere evolucionar el terminal del repartidor hacia una *Progressive Web App (PWA)* con *Wake Lock API* o una aplicación móvil híbrida con permisos de ubicación en segundo plano continuos.
3. **Escalamiento de WebSockets y Política de Retención Histórica:** Para flotas con alto volumen concurrente de conductores, se aconseja acoplar un adaptador *Redis Pub/Sub* a `Socket.io` para escalar horizontalmente múltiples instancias del servidor backend y establecer tareas programadas de archivado periódico sobre la tabla `driver_location_history`.
4. **Validación de Geocerca también en Capa Servidor:** Como refuerzo adicional de defensa en profundidad (*defense-in-depth*), se recomienda replicar la validación Haversine ($d \le 100\,\text{m}$) dentro del controlador `updateOrderStatus` en el backend verificando la última posición firmada del conductor al momento de registrar el estado `DELIVERED`.

---

# REFERENCIAS BIBLIOGRÁFICAS

* **Asamblea Nacional de la República Bolivariana de Venezuela.** (2000). *Constitución de la República Bolivariana de Venezuela*. Gaceta Oficial N° 5.453 Extraordinario, de fecha 24 de marzo de 2000.
* **Asamblea Nacional de la República Bolivariana de Venezuela.** (2001). *Ley Especial contra los Delitos Informáticos*. Gaceta Oficial N° 37.313, de fecha 30 de octubre de 2001.
* **Presidencia de la República Bolivariana de Venezuela.** (2001). *Decreto con Fuerza de Ley sobre Mensajes de Datos y Firmas Electrónicas (Decreto N° 1.204)*. Gaceta Oficial N° 37.148, de fecha 28 de febrero de 2001.
* **Cormen, T. H., Leiserson, C. E., Rivest, R. L., & Stein, C.** (2022). *Introduction to Algorithms* (4th ed.). MIT Press. (Fundamentos de complejidad computacional, grafos y heurísticas para el Problema del Agente Viajero).
* **Fette, I., & Melnikov, A.** (2011). *RFC 6455: The WebSocket Protocol*. Internet Engineering Task Force (IETF). Disponible en: https://datatracker.ietf.org/doc/html/rfc6455
* **Jones, M., Bradley, J., & Sakimura, N.** (2015). *RFC 7519: JSON Web Token (JWT)*. Internet Engineering Task Force (IETF). Disponible en: https://datatracker.ietf.org/doc/html/rfc7519
* **Leaflet & OpenStreetMap Contributors.** (2024). *Leaflet: An Open-Source JavaScript Library for Interactive Maps (v1.9.4)*. Disponible en: https://leafletjs.com/
* **Project OSRM.** (2024). *Open Source Routing Machine HTTP API Documentation*. Disponible en: https://project-osrm.org/docs/v5.24.0/api/
* **PostgreSQL Global Development Group.** (2024). *PostgreSQL 15 Documentation: JSON Types (jsonb) and GIN Indexes*. Disponible en: https://www.postgresql.org/docs/15/datatype-json.html
* **React Team / Meta Open Source.** (2024). *React 18 Documentation*. Disponible en: https://react.dev/
* **Socket.io.** (2024). *Socket.io v4 Documentation: Rooms and Real-Time Bidirectional Communication*. Disponible en: https://socket.io/docs/v4/
* **W3C.** (2022). *Geolocation API Specification*. World Wide Web Consortium. Disponible en: https://www.w3.org/TR/geolocation/
