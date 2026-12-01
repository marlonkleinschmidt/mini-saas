// docker/mongo/mongo-healthcheck.js — executado com: mongosh --quiet --nodb --file ... (§26.6)
// Idempotente: (1) ping, (2) rs.initiate se ainda não iniciado, (3) cria o usuário da aplicação
// se não existir. As senhas vêm dos arquivos de secret, nunca da linha de comando.
const fs = require('fs');
const env = process.env;
const rootPwd = fs.readFileSync(env.MONGO_INITDB_ROOT_PASSWORD_FILE, 'utf8').trim();
const appPwd = fs.readFileSync(env.MONGO_APP_PASSWORD_FILE, 'utf8').trim();
const conn = new Mongo('mongodb://127.0.0.1:27017/?directConnection=true');
const admin = conn.getDB('admin');
admin.auth(env.MONGO_INITDB_ROOT_USERNAME, rootPwd);
admin.runCommand({ ping: 1 });

let status;
try {
  status = admin.runCommand({ replSetGetStatus: 1 });
} catch (e) {
  status = { ok: 0, codeName: e.codeName };
}
if (status.codeName === 'NotYetInitialized') {
  admin.runCommand({
    replSetInitiate: { _id: env.MONGO_REPLICA_SET, members: [{ _id: 0, host: 'mongodb:27017' }] },
  });
  quit(1); // ainda não está PRIMARY; o próximo healthcheck confirma
}
const hello = admin.runCommand({ hello: 1 });
if (!hello.isWritablePrimary) quit(1);

const appDb = conn.getDB(env.MONGO_DB);
if (!appDb.getUser(env.MONGO_APP_USER)) {
  appDb.createUser({
    user: env.MONGO_APP_USER,
    pwd: appPwd,
    roles: [{ role: 'readWrite', db: env.MONGO_DB }],
  });
}
quit(0);
