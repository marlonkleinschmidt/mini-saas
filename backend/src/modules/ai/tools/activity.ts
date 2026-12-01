// §17.2 — registro do que as tools fizeram em uma resposta: `toolCalls` (nome, args, quantidade de
// resultados, duração) e `productRefs` (produtos retornados, sem repetição, no máximo 10).
import type { ToolCallRecord } from '../../chat/message.model.js';

const MAX_PRODUCT_REFS = 10;

export class ToolActivity {
  readonly toolCalls: ToolCallRecord[] = [];
  private readonly refs = new Set<string>();

  /** `onStart` avisa o usuário que o agente está consultando o catálogo (§16.3). */
  constructor(readonly onStart: (toolName: string) => void) {}

  record(call: ToolCallRecord, productIds: readonly string[]): void {
    this.toolCalls.push(call);
    for (const id of productIds) {
      if (this.refs.size >= MAX_PRODUCT_REFS) break;
      this.refs.add(id);
    }
  }

  get productRefs(): string[] {
    return [...this.refs];
  }
}
