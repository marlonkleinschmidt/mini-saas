// §17.1 — molde das tools de catálogo. Isolamento: a tool nunca recebe `tenantId` do LLM; os dados
// vêm do ProductService sob o contexto ALS restaurado pelo processador (o plugin de tenant filtra).
// Defesa em profundidade: o `runtime.context.tenantId` do agente precisa ser o tenant do contexto,
// senão a execução inteira é abortada (erros que não são de validação de argumentos sobem).
import { tool, type ToolRuntime } from '@langchain/core/tools';

import { getContext } from '../../../base/context/tenant-context.js';
import { TenantContextError } from '../../../base/errors/index.js';

import type { ToolActivity } from './activity.js';
import type { z } from 'zod';

/**
 * Contexto de execução do agente (`contextSchema`), definido pelo processador, nunca pelo LLM.
 * `type` (e não `interface`): o `ToolRuntime` só tipa contextos atribuíveis a `Record<string, unknown>`.
 */
export type AgentContext = {
  tenantId: string;
  userId: string;
};

export interface ToolOutcome {
  /** Resultado serializado em JSON compacto para o modelo. */
  result: unknown;
  resultCount: number;
  productIds: readonly string[];
}

interface CatalogToolDefinition<TSchema extends z.ZodObject> {
  name: string;
  description: string;
  schema: TSchema;
  run: (input: z.output<TSchema>) => Promise<ToolOutcome>;
}

function assertTenant(runtime: ToolRuntime<unknown, AgentContext>): void {
  const tenantId = getContext()?.tenantId;
  if (!tenantId || runtime.context?.tenantId !== tenantId) {
    throw new TenantContextError('tool de catálogo com tenant divergente do contexto');
  }
}

export function catalogTool<TSchema extends z.ZodObject>(
  activity: ToolActivity,
  { name, description, schema, run }: CatalogToolDefinition<TSchema>,
) {
  return tool(
    async (input: z.output<TSchema>, runtime: ToolRuntime<unknown, AgentContext>) => {
      assertTenant(runtime);
      activity.onStart(name);
      const startedAt = performance.now();
      const outcome = await run(input);
      activity.record(
        {
          name,
          args: input,
          resultCount: outcome.resultCount,
          durationMs: Math.round(performance.now() - startedAt),
        },
        outcome.productIds,
      );
      return JSON.stringify(outcome.result);
    },
    { name, description, schema },
  );
}
