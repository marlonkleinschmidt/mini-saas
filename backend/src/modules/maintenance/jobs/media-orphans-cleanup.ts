// §15.4 / §18.4 — `media.orphans-cleanup` (diário): apaga arquivos `orphan` há mais de 24 h (disco +
// documento) e uploads temporários abandonados em MEDIA_ROOT/tmp. Cada órfão é reivindicado de forma
// atômica (`orphan` → `deleted`) antes de sair do disco: um vínculo com produto feito ao mesmo tempo
// não aponta para um arquivo removido. Job de plataforma (todos os tenants).
import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';

import { maintenanceJobSchema } from '@mini-saas/shared';
import mongoose from 'mongoose';

import { createProcessor } from '../../../base/jobs/create-processor.js';
import { logger } from '../../../core/logger.js';
import { MediaFileModel } from '../../media/model.js';
import { mediaTmpDir, removeFile, resolveStorageKey } from '../../media/storage.js';

const ORPHAN_AGE_MS = 24 * 3600_000;
const BATCH_SIZE = 200;

async function removeOrphans(cutoff: Date): Promise<number> {
  let removed = 0;
  for (;;) {
    const batch = await MediaFileModel.find({
      status: 'orphan',
      updatedAt: mongoose.trusted({ $lt: cutoff }),
    })
      .select('_id')
      .limit(BATCH_SIZE)
      .lean();
    if (batch.length === 0) return removed;

    for (const { _id } of batch) {
      const claimed = await MediaFileModel.findOneAndUpdate(
        { _id, status: 'orphan', updatedAt: mongoose.trusted({ $lt: cutoff }) },
        { $set: { status: 'deleted' } },
        { new: true },
      );
      if (!claimed) continue;
      await removeFile(resolveStorageKey(claimed.storageKey));
      await MediaFileModel.deleteOne({ _id });
      removed += 1;
    }
  }
}

async function removeStaleUploads(cutoff: Date): Promise<number> {
  let entries: string[];
  try {
    entries = await readdir(mediaTmpDir);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return 0;
    throw err;
  }
  let removed = 0;
  for (const entry of entries) {
    const filePath = path.join(mediaTmpDir, entry);
    const info = await stat(filePath).catch(() => null);
    if (!info?.isFile() || info.mtime >= cutoff) continue;
    await removeFile(filePath);
    removed += 1;
  }
  return removed;
}

export const mediaOrphansCleanupProcessor = createProcessor(
  maintenanceJobSchema,
  async () => {
    const cutoff = new Date(Date.now() - ORPHAN_AGE_MS);
    const orphans = await removeOrphans(cutoff);
    const uploads = await removeStaleUploads(cutoff);
    logger.info({ orphans, uploads }, 'limpeza de media órfã concluída');
  },
  { scope: 'tenant' },
);
