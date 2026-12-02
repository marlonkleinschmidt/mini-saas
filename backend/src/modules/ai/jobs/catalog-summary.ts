// §17.5 — processador `ai.catalog-summary` (fila `ai`, somente no worker). Junta as estatísticas do
// `get_catalog_stats` e uma amostra de até 50 produtos ativos (do tenant do contexto, via plugin) e
// pede ao modelo, sem tools, um resumo executivo em pt-BR. O resumo vai para `task.result.summary`
// e a notificação leva a `/tarefas/{taskId}` (createProcessor).
import { catalogSummaryJobSchema } from '@mini-saas/shared';
import { UnrecoverableError } from 'bullmq';
import { HumanMessage, SystemMessage } from 'langchain';

import { createProcessor } from '../../../base/jobs/create-processor.js';
import { logger } from '../../../core/logger.js';
import { productsService } from '../../products/service.js';
import { tenantsService } from '../../tenants/service.js';
import { createChatModel, toUnrecoverableAiError } from '../llm.js';
import {
  buildCatalogSummaryRequest,
  CATALOG_SUMMARY_SYSTEM_PROMPT,
} from '../prompts/catalog-summary.js';
import { catalogStats, formatPrice } from '../tools/index.js';

const SAMPLE_SIZE = 50;
const RUN_TIMEOUT_MS = 2 * 60_000;
const SUMMARY_MAX_LENGTH = 20_000;

export const catalogSummaryProcessor = createProcessor(
  catalogSummaryJobSchema,
  async (data, job, { reportProgress, signal }) => {
    const [tenant, stats, sample] = await Promise.all([
      tenantsService.findById(data.tenantId),
      catalogStats(data.category),
      productsService.sampleActive(SAMPLE_SIZE, data.category),
    ]);
    if (stats.activeProducts === 0) {
      throw new UnrecoverableError(
        data.category
          ? 'Esta categoria não tem produtos ativos para resumir.'
          : 'O catálogo não tem produtos ativos para resumir.',
      );
    }
    await reportProgress(30);

    try {
      const response = await createChatModel('summary').invoke(
        [
          new SystemMessage(CATALOG_SUMMARY_SYSTEM_PROMPT),
          new HumanMessage(
            buildCatalogSummaryRequest({
              tenantName: tenant?.name ?? 'Empresa',
              ...(data.category && { category: data.category }),
              stats,
              sample: sample.map((product) => ({
                name: product.name,
                category: product.category,
                price: formatPrice(product.priceCents),
              })),
            }),
          ),
        ],
        { signal: AbortSignal.any([AbortSignal.timeout(RUN_TIMEOUT_MS), ...(signal ? [signal] : [])]) },
      );
      const summary = response.text.trim().slice(0, SUMMARY_MAX_LENGTH);
      if (!summary) throw new UnrecoverableError('O modelo não gerou o resumo. Tente novamente.');
      logger.info(
        {
          jobId: job.id,
          inputTokens: response.usage_metadata?.input_tokens ?? 0,
          outputTokens: response.usage_metadata?.output_tokens ?? 0,
          length: summary.length,
        },
        'resumo do catálogo gerado',
      );
      return { summary };
    } catch (err) {
      const unrecoverable = toUnrecoverableAiError(
        err,
        'Não foi possível gerar o resumo agora. Tente novamente mais tarde.',
      );
      if (unrecoverable && unrecoverable !== err) {
        logger.error({ err, jobId: job.id }, 'falha não retentável no resumo do catálogo');
      }
      throw unrecoverable ?? err;
    }
  },
  { scope: 'tenant' },
);
