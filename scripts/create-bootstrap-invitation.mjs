import { createRequire } from 'node:module';

const require = createRequire('C:/Users/tubom/AppData/Roaming/npm/node_modules/firebase-tools/package.json');
const auth = require('./lib/auth');
const scopes = require('./lib/scopes');

const account = auth.getGlobalDefaultAccount();
if (!account?.tokens?.refresh_token) {
  console.error('No hay sesión de Firebase CLI. Ejecute firebase login.');
  process.exit(1);
}

const token = await auth.getAccessToken(account.tokens.refresh_token, [scopes.CLOUD_PLATFORM]);
const accessToken = token.access_token;
const projectId = 'gsarq-90242';
const base = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`;

async function list(collectionName) {
  const response = await fetch(`${base}/${collectionName}?pageSize=10`, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  const data = await response.json();
  return {
    status: response.status,
    count: data.documents?.length || 0,
    ids: (data.documents || []).map((doc) => doc.name.split('/').pop())
  };
}

for (const name of ['proyectos', 'usuarios', 'miembros', 'invitaciones', 'configuracion']) {
  const result = await list(name);
  console.log(`${name}: status=${result.status} count=${result.count} ids=${result.ids.join(',')}`);
}

const existing = await list('invitaciones');
if (existing.ids.includes('GSAR-INIC-2026')) {
  console.log('INVITACION_EXISTENTE=GSAR-INIC-2026');
  process.exit(0);
}

const code = 'GSAR-INIC-2026';
const create = await fetch(`${base}/invitaciones?documentId=${code}`, {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    fields: {
      codigo: { stringValue: code },
      usado: { booleanValue: false },
      activo: { booleanValue: true },
      creadoPor: { stringValue: 'consola' },
      creadoEn: { timestampValue: new Date().toISOString() }
    }
  })
});

const created = await create.json();
if (!create.ok) {
  console.error('No se pudo crear la invitación inicial.', created.error?.message || create.status);
  process.exit(1);
}

console.log(`INVITACION_CREADA=${code}`);
