const webpush = require("web-push");
const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY } = require("./config");
const { query } = require("./db");

if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
  console.warn("[push] VAPID keys no configuradas en .env. Las notificaciones push no funcionarán.");
} else {
  webpush.setVapidDetails(
    "mailto:admin@churchconnect.local",
    VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY
  );
}

async function enviarPush(usuarioId, titulo, mensaje, datosExtra = {}) {
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
    console.warn("[push] VAPID keys no configuradas. Push no enviado.");
    return { sent: 0, failed: 0 };
  }

  const result = await query(
    "SELECT id, endpoint, keys_p256dh, keys_auth FROM push_subscriptions WHERE usuario_id = $1",
    [usuarioId]
  );

  if (result.rows.length === 0) {
    return { sent: 0, failed: 0 };
  }

  const payload = JSON.stringify({ title: titulo, body: mensaje, ...datosExtra });
  let sent = 0;
  let failed = 0;

  for (const sub of result.rows) {
    try {
      const pushSubscription = {
        endpoint: sub.endpoint,
        keys: {
          p256dh: sub.keys_p256dh,
          auth: sub.keys_auth,
        },
      };

      await webpush.sendNotification(pushSubscription, payload);
      await query(
        "UPDATE push_subscriptions SET last_used_at = NOW() WHERE id = $1",
        [sub.id]
      );
      sent++;
    } catch (err) {
      if (err.statusCode === 410 || err.statusCode === 404) {
        await query("DELETE FROM push_subscriptions WHERE id = $1", [sub.id]);
        console.log(`[push] Suscripción ${sub.id} eliminada (Gone/NotFound)`);
      } else {
        console.error(`[push] Error enviando push a suscripción ${sub.id}:`, err.message);
      }
      failed++;
    }
  }

  return { sent, failed };
}

async function subscribeUser(usuarioId, subscription, dispositivoInfo = null) {
  const { endpoint, keys } = subscription;
  const result = await query(
    `INSERT INTO push_subscriptions (usuario_id, endpoint, keys_p256dh, keys_auth, dispositivo_info, last_used_at)
     VALUES ($1, $2, $3, $4, $5, NOW())
     ON CONFLICT (endpoint)
     DO UPDATE SET
       keys_p256dh = EXCLUDED.keys_p256dh,
       keys_auth = EXCLUDED.keys_auth,
       dispositivo_info = EXCLUDED.dispositivo_info,
       last_used_at = NOW()
     RETURNING id`,
    [usuarioId, endpoint, keys.p256dh, keys.auth, dispositivoInfo || null]
  );
  return result.rows[0];
}

async function unsubscribeUser(endpoint) {
  await query("DELETE FROM push_subscriptions WHERE endpoint = $1", [endpoint]);
  return true;
}

async function getUsuarioIdsByGrupo(grupo) {
  const result = await query(
    `SELECT DISTINCT u.id FROM users u
     LEFT JOIN maestros m ON m.id = u.maestro_id
     WHERE u.estado = 'activo'
       AND (
         m.grupo = $1
         OR u.role IN ('admin', 'supervisor', 'digitador')
       )`,
    [grupo]
  );
  return result.rows.map(row => row.id);
}

module.exports = { enviarPush, subscribeUser, unsubscribeUser, getUsuarioIdsByGrupo };
