import { ConfirmDialog, toast } from '../../../components/ui';
import { errorMessage } from '../../../lib/form';
import { useDeleteProduct } from '../hooks/use-products';

import type { ProductDTO } from '@mini-saas/shared';

interface DeleteProductDialogProps {
  product: Pick<ProductDTO, 'id' | 'name'> | null;
  onClose: () => void;
  onDeleted?: () => void | Promise<void>;
}

/** D-18 — exclusão física, confirmada (§21.3). */
export function DeleteProductDialog({ product, onClose, onDeleted }: DeleteProductDialogProps) {
  const deleteProduct = useDeleteProduct();

  function confirm() {
    if (!product) return;
    deleteProduct.mutate(product.id, {
      onSuccess: () => {
        toast.success('Produto excluído', product.name);
        onClose();
        void onDeleted?.();
      },
      onError: (error) => {
        toast.error('Não foi possível excluir', errorMessage(error));
        onClose();
      },
    });
  }

  return (
    <ConfirmDialog
      open={product !== null}
      onClose={onClose}
      onConfirm={confirm}
      loading={deleteProduct.isPending}
      variant='danger'
      title='Excluir produto?'
      description={`"${product?.name ?? ''}" será excluído definitivamente. Esta ação não pode ser desfeita.`}
      confirmLabel='Excluir'
    />
  );
}
