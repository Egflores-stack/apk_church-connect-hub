# Reporte de Auditoría de Seguridad Preventiva — LIDERA (church-connect-hub)

**Auditor:** Jules, Software Engineer
**Fecha:** Febrero 2026
**Entorno de Destino:** Servidor VPS Windows (Node/Express, PostgreSQL, IIS)

---

## Resumen Ejecutivo

Antes de migrar el sistema **LIDERA** al nuevo servidor VPS Windows, se ha realizado un diagnóstico de seguridad exhaustivo de toda la base de código. Se identificó tráfico previo de reconocimiento automatizado intentando acceder a rutas sensibles como `/.git/config` y `/api/.env`. Si bien el sistema respondió correctamente con `404 Not Found`, este comportamiento confirma la exposición a escaneos persistentes y justifica plenamente la implementación de medidas preventivas antes de la migración.

Durante esta auditoría se ha clasificado cada uno de los 7 pilares analizados utilizando la siguiente nomenclatura de criticidad:
* ✅ **Seguro**: No se detectaron fallos o se ha fortificado la protección.
* ⚠️ **Requiere atención**: Hallazgos de riesgo bajo o moderado, o dependencias con vulnerabilidades.
* 🔴 **Crítico**: Vulnerabilidad o configuración insegura que compromete directamente la integridad o confidencialidad en producción.

---

## Diagnóstico y Resultados de la Auditoría

### 1. DEPENDENCIAS VULNERABLES
* **Estado:** ⚠️ Requiere atención
* **Riesgo:** Moderado / Alto en desarrollo.
* **Descripción del Riesgo:** Las vulnerabilidades en dependencias de desarrollo (como `vitest` y `esbuild`/`vite`) permiten lectura arbitraria de archivos o ejecución de código local en el servidor de desarrollo. En producción, librerías como `ws` (DoS de agotamiento de memoria) y `xlsx` (contaminación de prototipos) incrementan la superficie de ataque del backend y frontend.
* **Evidencia Real (`npm audit`):**

  **Frontend:**
  * **13 vulnerabilidades** encontradas (2 low, 3 moderate, 7 high, 1 critical).
  * **Vulnerabilidad Crítica:** `vitest` < 3.2.6 (Lectura y ejecución arbitraria de archivos a través del servidor UI). Resoluble mediante actualización limpia.
  * **Vulnerabilidades High:** `postcss` <= 8.5.17 (XSS y lectura arbitraria de archivos), `ws` 8.0.0-8.20.1 (agotamiento de memoria y revelación de memoria no inicializada), `js-yaml` < 4.2.0 (DoS), `form-data` (CRLF injection), `brace-expansion` (DoS).
  * **Vulnerabilidades Moderate:** `esbuild` <= 0.24.2 (bypasses CORS en dev server; requiere upgrade mayor de `vite`), `react-router` / `react-router-dom` < 6.30.4 (Open redirect).
  * **Sin solución automática:** `xlsx` (Prototype Pollution & ReDoS). No hay parche oficial provisto por npm sin cambiar de librería o migrar la lógica.

  **Backend:**
  * **5 vulnerabilidades moderadas** encontradas.
  * `qs` < 6.15.2 (DoS por TypeError). Resoluble limpiamente vía `npm audit fix`.
  * `uuid` / `googleapis` (Falta de límites de buffer; requiere actualización mayor de `googleapis` a v173.0.0, lo cual es un breaking change potencial).

* **Corrección Recomendada:**
  1. Ejecutar `npm audit fix` en el backend para corregir `qs` sin impacto.
  2. Ejecutar `npm audit fix` en el frontend para actualizar `vitest`, `postcss`, `ws`, `react-router-dom`, `form-data`, `js-yaml` y `brace-expansion` sin romper cambios mayores.
  3. Evaluar con Edwin la actualización mayor de `googleapis` en el backend si se utiliza la integración con Google Calendar.
  4. Para `xlsx` en el frontend, mitigar asegurando que los archivos subidos al reporte de asistencia provienen exclusivamente de fuentes de confianza, o migrar a una alternativa moderna como `exceljs`.

---

### 2. ARCHIVOS SENSIBLES EXPUESTOS
* **Estado:** ✅ Seguro
* **Riesgo:** Si bien no hay fugas en el historial, la exposición pública del directorio `.git` o de `.env` en IIS permitiría a atacantes descargar el código fuente completo o las llaves de base de datos y NVIDIA API.
* **Evidencia Real:**
  * El archivo `.gitignore` en la raíz ignora explícitamente `node_modules/`, `*.local`, `.env`, `.env.*`, y `backend/auth_info_baileys/`.
  * Se ejecutó el comando de búsqueda profunda en el historial de Git:
    ```bash
    git log --all --full-history -- ".env" "frontend/.env" "backend/.env"
    ```
    La salida fue **completamente vacía**, confirmando que **NUNCA** se han subido archivos de entorno al repositorio.
  * No se encontraron llaves de API hardcodeadas (como contraseñas de producción o credenciales reales) en el código fuente. Las credenciales de base de datos se configuran dinámicamente mediante variables de entorno en `backend/src/config.js`.

* **Corrección Recomendada (IIS web.config):**
  Dado que IIS sirve la aplicación en producción, se debe añadir un archivo `web.config` en el directorio raíz de distribución del servidor web para bloquear por completo el acceso público a carpetas ocultas o de configuración. Recomendamos agregar la siguiente regla de filtrado de solicitudes (`requestFiltering`):

  ```xml
  <?xml version="1.0" encoding="utf-8"?>
  <configuration>
    <system.webServer>
      <security>
        <requestFiltering>
          <!-- Bloquea explícitamente el acceso a archivos y carpetas sensibles -->
          <hiddenSegments>
            <add segment=".git" />
            <add segment="node_modules" />
            <add segment=".env" />
            <add segment="sql" />
          </hiddenSegments>
          <fileExtensions>
            <add fileExtension=".env" allowed="false" />
            <add fileExtension=".sql" allowed="false" />
          </fileExtensions>
        </requestFiltering>
      </security>
    </system.webServer>
  </configuration>
  ```

---

### 3. AUTENTICACIÓN Y RATE LIMITING
* **Estado:** ✅ Seguro *(¡Fortificado durante esta auditoría!)*
* **Riesgo:** Ataques de fuerza bruta (diccionario de contraseñas) contra el inicio de sesión.
* **Evidencia Real y Acciones Tomadas:**
  * **Análisis previo:** El inicio de sesión utilizaba el limitador de tasa general (20 solicitudes por minuto), el cual es demasiado permisivo frente a ataques dirigidos de diccionario.
  * **Fortificación implementada:** Se ha implementado un limitador de tasa dedicado para el login (`loginRateLimit`) en `backend/src/middleware/rateLimit.js`, configurado para un máximo de **5 intentos por IP cada 15 minutos**.
  * Se integró este middleware directamente en `backend/src/index.js` sobre la ruta `POST /api/auth/login`.
  * Se verificó el correcto bloqueo escribiendo y ejecutando un script de prueba secuencial (`node test_rate_limit.js`), que confirmó que el servidor responde correctamente con **status 429** y código de error `LOGIN_RATE_LIMIT_EXCEEDED` en el sexto intento, enviando las cabeceras estándar de límite y remanente.
  * Se confirmó que las contraseñas se almacenan hasheadas de forma ultra segura en PostgreSQL utilizando el algoritmo **PBKDF2Sync con SHA512**, salts aleatorios de 16 bytes y **120,000 iteraciones** (en `backend/src/auth.js`), además de usar comparaciones de tiempo constante (`crypto.timingSafeEqual`) para evitar ataques de canal lateral de tiempo.
  * Se validó que si el secreto de firmado `AUTH_SECRET` no está configurado en producción, el servidor backend **cancela su arranque de inmediato** previniendo firmas por defecto inseguras.

* **Corrección Recomendada:**
  * En el nuevo entorno de producción, garantizar que las variables `AUTH_SECRET` y `QR_SECRET` utilicen cadenas largas generadas mediante criptografía segura (por ejemplo, `openssl rand -base64 32`).

---

### 4. CORS Y HEADERS DE SEGURIDAD
* **Estado:** 🔴 Crítico
* **Riesgo:** Exposición total de la API a peticiones Cross-Origin maliciosas. Al estar configurado con `*`, cualquier sitio web malicioso abierto en el navegador de un usuario autenticado podría realizar peticiones a la API y extraer información confidencial de la base de datos (debido al bypass de políticas CORS).
* **Evidencia Real:**
  * Aunque existe un middleware CORS seguro en `backend/src/middleware/cors.js` que filtra los orígenes esperados usando la variable de entorno `CORS_ORIGINS`, la respuesta JSON de los endpoints es procesada por las funciones auxiliares en `backend/src/http.js`:
    ```javascript
    function sendJson(res, statusCode, payload) {
      res.writeHead(statusCode, {
        "Content-Type": "application/json; charset=utf-8",
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
      });
      res.end(JSON.stringify(payload));
    }
    ```
    Dado que `res.writeHead` sobrescribe los encabezados previamente establecidos mediante `res.setHeader()` en el middleware CORS, **todas las respuestas JSON y errores del backend se devuelven siempre con `"Access-Control-Allow-Origin": "*"`**, ignorando la configuración segura del middleware.

* **Corrección Recomendada:**
  Eliminar los encabezados de control de acceso redundantes y peligrosos dentro de `sendJson` y `sendNoContent` en `backend/src/http.js` para permitir que únicamente el middleware CORS controle la política de origen.

  *Modificación propuesta para `backend/src/http.js`:*
  ```javascript
  function sendJson(res, statusCode, payload) {
    res.writeHead(statusCode, {
      "Content-Type": "application/json; charset=utf-8"
      // Eliminar Access-Control-Allow-Origin, Methods, Headers
    });
    res.end(JSON.stringify(payload));
  }
  ```
  Adicionalmente, se recomienda inyectar cabeceras de seguridad fundamentales (como `X-Content-Type-Options: nosniff` y `X-Frame-Options: DENY`) directamente en las respuestas HTTP para mitigar ataques de clickjacking y sniffing de tipos mime.

---

### 5. INYECCIÓN SQL
* **Estado:** ✅ Seguro
* **Riesgo:** El acceso directo o manipulación de datos sensibles mediante inyecciones SQL si se concatenaran variables en las consultas de base de datos.
* **Evidencia Real:**
  * Se analizó la totalidad de consultas en `backend/src/db.js` y rutas asociadas. Todas utilizan de manera robusta y exclusiva consultas parametrizadas provistas por el driver `pg` (ej. `query("SELECT ... WHERE id = $1", [id])`).
  * Los módulos de Inteligencia Artificial (asistente virtual Text-to-SQL en `backend/src/routes/ia.js`) que generan sentencias dinámicas cuentan con un analizador de seguridad estricto que rechaza cualquier consulta que no comience por `SELECT` o que contenga palabras clave destructivas (`INSERT`, `UPDATE`, `DELETE`, `DROP`, `ALTER`, etc.).

---

### 6. ENDPOINTS PÚBLICOS NUEVOS
* **Estado:** ✅ Seguro
* **Riesgo:** Abuso por parte de spambots de registro público que llenen la base de datos de usuarios falsos o causen denegación de servicio.
* **Evidencia Real:**
  * El endpoint `POST /api/public/registro` (implementado en `backend/src/routes/public.js`) incluye:
    1. **Honeypot (`website`):** Si un bot automático rellena el campo oculto `website`, el servidor simula un registro exitoso (retornando 201) pero descarta los datos de manera inmediata y silenciosa sin tocar la base de datos.
    2. **Rate Limiting por IP local:** Limita de manera estricta a un máximo de **5 registros por IP por hora**, evitando inundaciones de peticiones de spam.
    3. **Deduplicación:** Si un maestro, staff o coordinador ya existe con el mismo teléfono o email, el sistema actualiza el registro existente en lugar de duplicarlo de manera infinita.

---

### 7. MANEJO DE ERRORES
* **Estado:** ✅ Seguro
* **Riesgo:** Exposición de rutas internas de archivos, nombres de tablas, columnas o fallos de conexión a la base de datos en las respuestas JSON hacia el frontend.
* **Evidencia Real:**
  * El manejador global de excepciones en `backend/src/index.js` y las utilidades de formateo del logger en `backend/src/middleware/logger.js` sanean los detalles del error antes de mandarlos al cliente.
  * Si la variable `NODE_ENV` está establecida en `"production"`, los detalles técnicos de los errores (`detail`) se establecen como `undefined` (ocultos de la respuesta HTTP), asegurando que un atacante no pueda deducir detalles sobre la arquitectura del servidor.

---

## Plan de Acción Recomendado para la Migración

Para asegurar una transición exitosa y libre de riesgos al nuevo servidor VPS Windows con IIS, se sugiere realizar los siguientes pasos de remediación tecnológica de forma priorizada:

1. **[Prioridad Alta] Corregir CORS en `backend/src/http.js`**: Remover el wildcard `*` de `sendJson` y `sendNoContent` para obligar al servidor a usar la lista de orígenes autorizados.
2. **[Prioridad Alta] Configurar variables de entorno seguras**: Garantizar que el nuevo servidor cuente con valores largos y aleatorios para `AUTH_SECRET` y `QR_SECRET`, y establecer de forma estricta la variable `NODE_ENV=production`.
3. **[Prioridad Media] Configurar `web.config` en IIS**: Colocar el archivo de filtrado de solicitudes para blindar el acceso a `.git`, `.env` y carpetas del código fuente.
4. **[Prioridad Media] Actualizar dependencias de desarrollo**: Ejecutar `npm update` o `npm audit fix` en el frontend para solventar las alertas de seguridad en herramientas críticas como `vitest` y `postcss`.
