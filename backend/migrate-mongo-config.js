// Opções estáticas do migrate-mongo (§24.3). A conexão (`mongodb`) é injetada por
// src/scripts/migrate.ts a partir de core/config.ts — único leitor de process.env —, que é o runner
// de up/down/status. A CLI do pacote é usada apenas para `migrate:create` (não conecta ao banco).
export default {
  migrationsDir: 'migrations',
  changelogCollectionName: 'changelog',
  lockCollectionName: 'changelog_lock',
  lockTtl: 300,
  migrationFileExtension: '.js',
  useFileHash: false,
  moduleSystem: 'esm',
};
