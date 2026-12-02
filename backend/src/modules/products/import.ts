// §14.8 / §20.2 — disparo da importação CSV (api): guarda o arquivo em media e cria a tarefa. O
// processamento (parse, validação e gravação) acontece só no worker (`jobs/import-csv.ts`).
import { JOB_NAMES, PRODUCT_IMPORT_COLUMNS, type TaskDTO } from '@mini-saas/shared';

import { mediaService, type UploadedFile } from '../media/service.js';
import { tasksService } from '../tasks/service.js';

import type { AuthContext } from '../../core/middlewares/authenticate.js';

// BOM: o Excel abre o modelo em UTF-8 (acentos corretos); a importação ignora o BOM.
const TEMPLATE_ROWS = [
  PRODUCT_IMPORT_COLUMNS.join(','),
  'Caneca de cerâmica,"Caneca branca, 300 ml",49.90,Utilidades,CAN-300,25,active,',
  'Camiseta básica,Algodão penteado,"79,90",Vestuário,,,active,',
];

const BOM = String.fromCharCode(0xfeff);

export const IMPORT_TEMPLATE = {
  fileName: 'modelo-importacao-produtos.csv',
  content: `${BOM}${TEMPLATE_ROWS.join('\r\n')}\r\n`,
};

export const productImportService = {
  /**
   * 202 com a tarefa. O mesmo arquivo (sha256) enviado de novo em 1 minuto devolve a mesma tarefa;
   * a cópia repetida fica órfã e sai na limpeza de media.
   */
  async start(auth: AuthContext, file: UploadedFile | undefined): Promise<TaskDTO> {
    const stored = await mediaService.storeImport(auth, file);
    return tasksService.start(auth, {
      type: 'import.products_csv',
      queue: 'imports',
      jobName: JOB_NAMES.importProductsCsv,
      input: { fileId: stored.id, fileName: stored.originalName },
      idempotencyInput: { sha256: stored.sha256 },
      payload: { mediaFileId: stored.id },
    });
  },
};
